using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Linq;

namespace RadianN.BiQuinary
{
    public enum WaveProbe { None, Invalid, Carry }

    public sealed class WaveCycle
    {
        public IReadOnlyList<int> B { get; }
        public int LoadN { get; }
        public int Rcin { get; }
        public IReadOnlyDictionary<string, int> Skew { get; }
        public IReadOnlyDictionary<int, int> Inject { get; }
        public WaveProbe Probe { get; }

        public WaveCycle(int low, int high, int loadN, int rcin = 1,
            IReadOnlyDictionary<string, int> skew = null, IReadOnlyDictionary<int, int> inject = null,
            WaveProbe probe = WaveProbe.None)
        {
            DecimalLogic.CheckCode(low, nameof(low));
            DecimalLogic.CheckCode(high, nameof(high));
            DecimalLogic.CheckBit(loadN, nameof(loadN));
            DecimalLogic.CheckBit(rcin, nameof(rcin));
            B = Array.AsReadOnly(new[] { low, high });
            LoadN = loadN;
            Rcin = rcin;
            var delays = skew?.ToDictionary(entry => entry.Key, entry => entry.Value) ?? new Dictionary<string, int>();
            foreach (var entry in delays)
                if (!CardCircuit.Bits.Contains(entry.Key) || entry.Value < 0)
                    throw new ArgumentOutOfRangeException(nameof(skew));
            Skew = new ReadOnlyDictionary<string, int>(delays);
            var injected = inject?.ToDictionary(entry => entry.Key, entry => entry.Value) ?? new Dictionary<int, int>();
            foreach (var entry in injected)
            {
                if (entry.Key < 0 || entry.Key > 1) throw new ArgumentOutOfRangeException(nameof(inject));
                DecimalLogic.CheckCode(entry.Value, nameof(inject));
            }
            Inject = new ReadOnlyDictionary<int, int>(injected);
            Probe = probe;
        }
    }

    public readonly struct Transition
    {
        public double Time { get; }
        public int Value { get; }

        internal Transition(double time, int value)
        {
            Time = time;
            Value = value;
        }
    }

    public sealed class WaveResult
    {
        public int Edges { get; }
        public IReadOnlyDictionary<string, int> Initial { get; }
        public IReadOnlyDictionary<string, IReadOnlyList<Transition>> Transitions { get; }
        public IReadOnlyDictionary<string, IReadOnlyList<Transition>> Observations { get; }
        public IReadOnlyList<string> Violations { get; }
        public IReadOnlyList<string> Mismatches { get; }

        internal WaveResult(int edges, Dictionary<string, int> initial,
            Dictionary<string, List<Transition>> transitions, Dictionary<string, IReadOnlyList<Transition>> observations,
            List<string> violations, List<string> mismatches)
        {
            Edges = edges;
            Initial = new ReadOnlyDictionary<string, int>(initial);
            Transitions = new ReadOnlyDictionary<string, IReadOnlyList<Transition>>(
                transitions.ToDictionary(entry => entry.Key, entry => (IReadOnlyList<Transition>)entry.Value.AsReadOnly()));
            Observations = new ReadOnlyDictionary<string, IReadOnlyList<Transition>>(observations);
            Violations = violations.AsReadOnly();
            Mismatches = mismatches.AsReadOnly();
        }
    }

    public static class Waveform
    {
        private const int InputDelay = 30;
        private static readonly int MaxCaptureDelay = Timing.Sequence.Values.Max(spec => spec.ClockToQ);
        private static readonly Lazy<CardCircuit> Circuit = new Lazy<CardCircuit>(() => CardCircuit.LoadUnit(2));

        public static WaveResult Simulate(IReadOnlyList<WaveCycle> cycles, int periodNs, UnitState start = null)
        {
            if (cycles == null || cycles.Count == 0 || cycles.Any(cycle => cycle == null))
                throw new ArgumentException("At least one cycle is required", nameof(cycles));
            if (periodNs <= 0) throw new ArgumentOutOfRangeException(nameof(periodNs));
            start = start ?? new UnitState(new[] { DecimalLogic.PackDigit(7), DecimalLogic.PackDigit(2) }, 1, 1, 1);
            if (start.Q.Count != 2) throw new ArgumentException("A waveform uses exactly two digits", nameof(start));
            return new Simulation(Circuit.Value, start, cycles, periodNs).Run();
        }

        private sealed class Simulation
        {
            private readonly IReadOnlyList<WaveCycle> cycles;
            private readonly IReadOnlyList<Chip> chips;
            private readonly double period;
            private readonly Dictionary<string, int> state, values, initial;
            private readonly Dictionary<string, List<(Chip Chip, Pin Pin)>> readers;
            private readonly Dictionary<string, List<Transition>> pending = new Dictionary<string, List<Transition>>();
            private readonly Dictionary<string, List<Transition>> changes = new Dictionary<string, List<Transition>>();
            private readonly Dictionary<string, IReadOnlyList<Transition>> observations =
                new Dictionary<string, IReadOnlyList<Transition>>();
            private readonly List<string> violations = new List<string>();
            private readonly List<string> mismatches = new List<string>();
            private readonly List<(double Time, UnitOutput Before, UnitState After)> edges =
                new List<(double Time, UnitOutput Before, UnitState After)>();
            private UnitState reference;

            internal Simulation(CardCircuit circuit, UnitState start, IReadOnlyList<WaveCycle> cycles, int period)
            {
                this.cycles = cycles;
                this.period = period;
                chips = circuit.Chips;
                reference = start;
                state = new Dictionary<string, int>
                {
                    ["c0.U1"] = start.Q[0], ["c1.U1"] = start.Q[1],
                    ["m.U2"] = start.Sync1 | (start.Run << 1) | (start.Fault << 2)
                };
                var input = new Dictionary<string, int>
                {
                    ["MIR"] = 0, ["INV"] = 0, ["CE"] = 1, ["K"] = 0, ["FREQ2_n"] = 1, ["FREQ3_n"] = 1,
                    ["LOAD_n"] = cycles[0].LoadN, ["RCIN"] = 1, ["CLK"] = 0
                };
                foreach (var bit in Bits(cycles[0])) input[bit.Net] = bit.Value;
                values = circuit.Evaluate(input, state);
                initial = new Dictionary<string, int>(values);
                readers = chips.SelectMany(chip => chip.Inputs.Where(pin => pin.Net != null).Select(pin => (Chip: chip, Pin: pin)))
                    .GroupBy(link => link.Pin.Net).ToDictionary(group => group.Key, group => group.ToList());
            }

            private static IEnumerable<(string Net, string Bit, int Value)> Bits(WaveCycle cycle)
            {
                for (int digit = 0; digit < 2; digit++)
                    for (int bit = 0; bit < 4; bit++)
                    {
                        string name = CardCircuit.Bits[bit];
                        yield return ($"B{digit}_{name}", name, Gates.Bit(cycle.B[digit], 3 - bit));
                    }
            }

            internal WaveResult Run()
            {
                var input = Events().OrderBy(e => e.Time).ToArray();
                int next = 0;
                double end = cycles.Count * period + Math.Max(period / 2, MaxCaptureDelay);
                while (true)
                {
                    double nextInput = next < input.Length ? input[next].Time : double.PositiveInfinity;
                    double nextOutput = pending.Values.Where(queue => queue.Count > 0)
                        .Select(queue => queue[0].Time).DefaultIfEmpty(double.PositiveInfinity).Min();
                    double time = Math.Min(nextInput, nextOutput);
                    if (time > end) break;
                    var events = new Dictionary<string, int>();
                    Event clock = null;
                    while (next < input.Length && input[next].Time == time)
                    {
                        Event item = input[next++];
                        if (item.Injection) Inject(cycles[item.Cycle], time);
                        else if (item.Cycle >= 0) clock = item;
                        else events[item.Net] = item.Value;
                    }
                    foreach (var entry in pending)
                    {
                        if (entry.Value.Count == 0 || entry.Value[0].Time != time) continue;
                        events[entry.Key] = entry.Value[0].Value;
                        entry.Value.RemoveAt(0);
                    }
                    Apply(events, time);
                    if (clock == null) continue;
                    WaveCycle cycle = cycles[clock.Cycle];
                    var logical = new UnitInput(cycle.B, porN: cycle.Rcin, loadN: cycle.LoadN);
                    var before = Gates.UnitOut(reference, logical);
                    reference = Gates.UnitStep(reference, logical);
                    edges.Add((time, before, reference));
                    Apply(new Dictionary<string, int> { ["CLK"] = 1 }, time);
                }
                Verify();
                return new WaveResult(edges.Count, initial, changes, observations, violations, mismatches);
            }

            private IEnumerable<Event> Events()
            {
                for (int i = 0; i < cycles.Count; i++)
                {
                    WaveCycle cycle = cycles[i];
                    double begin = i * period;
                    if (i > 0)
                    {
                        foreach (var bit in Bits(cycle))
                        {
                            cycle.Skew.TryGetValue(bit.Bit, out int skew);
                            yield return new Event(begin + InputDelay + skew, bit.Net, bit.Value);
                        }
                        yield return new Event(begin + InputDelay, "LOAD_n", cycle.LoadN);
                    }
                    yield return new Event(begin + period / 2, "RCIN", cycle.Rcin);
                    if (cycle.Inject.Count > 0) yield return new Event(begin + InputDelay, null, 0, i, true);
                    yield return new Event(begin + period, "CLK", 1, i);
                    yield return new Event(begin + period + period / 2, "CLK", 0);
                }
            }

            private void Inject(WaveCycle cycle, double time)
            {
                var q = reference.Q.ToArray();
                foreach (var entry in cycle.Inject)
                {
                    Chip chip = chips.First(candidate => candidate.Id == $"c{entry.Key}.U1");
                    state[chip.Id] = entry.Value;
                    Drive(chip, time, chip.Output(chip.Read(values), entry.Value));
                    q[entry.Key] = entry.Value;
                }
                reference = new UnitState(q, reference.Sync1, reference.Run, reference.Fault);
            }

            private void Schedule(string net, double time, int value)
            {
                if (!pending.TryGetValue(net, out var queue)) pending.Add(net, queue = new List<Transition>());
                queue.RemoveAll(change => change.Time >= time);
                int previous = queue.Count == 0 ? values[net] : queue[queue.Count - 1].Value;
                if (previous != value) queue.Add(new Transition(time, value));
            }

            private void Drive(Chip chip, double time, Dictionary<string, int> output)
            {
                foreach (Pin pin in chip.Outputs) Schedule(pin.Net, time, output[pin.Name]);
            }

            private void Apply(Dictionary<string, int> events, double time)
            {
                var affected = new Dictionary<Chip, (Dictionary<string, int> Before, List<Pin> Pins)>();
                foreach (var entry in events)
                {
                    if (values[entry.Key] == entry.Value || !readers.TryGetValue(entry.Key, out var links)) continue;
                    foreach (var link in links)
                    {
                        if (!affected.TryGetValue(link.Chip, out var update))
                        {
                            update = (link.Chip.Read(values), new List<Pin>());
                            affected.Add(link.Chip, update);
                        }
                        update.Pins.Add(link.Pin);
                    }
                }
                foreach (var entry in events)
                {
                    if (values[entry.Key] == entry.Value) continue;
                    values[entry.Key] = entry.Value;
                    if (!changes.TryGetValue(entry.Key, out var log))
                        changes.Add(entry.Key, log = new List<Transition>());
                    log.Add(new Transition(time, entry.Value));
                }
                foreach (var entry in affected)
                {
                    Chip chip = entry.Key;
                    var (before, pins) = entry.Value;
                    var now = chip.Read(values);
                    if (chip.Sequential)
                    {
                        SequenceTiming spec = Timing.Sequence[chip.Part];
                        if (!chip.Cleared(before) && chip.Cleared(now))
                        {
                            state[chip.Id] = 0;
                            Drive(chip, time + spec.ClearToQ, chip.Output(now, 0));
                        }
                        else if (!chip.Cleared(now) && pins.Any(pin => pin.Clock && now[pin.Name] == 1))
                        {
                            int next = chip.Capture(now, state[chip.Id]);
                            state[chip.Id] = next;
                            Drive(chip, time + spec.ClockToQ, chip.Output(now, next));
                        }
                        continue;
                    }

                    var oldOutput = chip.Output(before);
                    var newOutput = chip.Output(now);
                    foreach (Pin output in chip.Outputs)
                    {
                        int newValue = newOutput[output.Name];
                        if (oldOutput[output.Name] == newValue) continue;
                        int delay = -1;
                        foreach (Pin pin in pins)
                            if (Timing.TryDelay(chip, pin, output, out int ns)) delay = Math.Max(delay, ns);
                        if (delay < 0) throw new InvalidOperationException($"Missing delay: {chip.Id}.{output.Name}");
                        Schedule(output.Net, time + delay, newValue);
                    }
                }
            }

            private IEnumerable<Transition> Changes(string net) =>
                changes.TryGetValue(net, out var list) ? (IEnumerable<Transition>)list : Array.Empty<Transition>();

            private Transition? Before(string net, double time, Func<Transition, bool> filter = null) =>
                Changes(net).Where(change => change.Time <= time && (filter == null || filter(change)))
                    .Select(change => (Transition?)change).LastOrDefault();

            private int At(string net, double time) => Before(net, time)?.Value ?? initial[net];

            private int DigitAt(string prefix, double time)
            {
                int code = 0;
                foreach (string bit in CardCircuit.Bits) code = (code << 1) | At(prefix + "_" + bit, time);
                return code;
            }

            private void Verify()
            {
                foreach (var edge in edges)
                {
                    double time = edge.Time;
                    for (int digit = 0; digit < 2; digit++)
                    {
                        Compare($"Q{digit} before", time, DigitAt("Q" + digit, time), edge.Before.Q[digit]);
                        Compare($"R{digit}", time, DigitAt("R" + digit, time), edge.Before.R[digit]);
                        Compare($"Q{digit} after", time, DigitAt("Q" + digit, time + Timing.Sequence["74x173"].ClockToQ),
                            edge.After.Q[digit]);
                    }
                    Compare("FAULT before", time, At("FAULT", time), edge.Before.Fault);
                    Compare("COUT", time, At("C2", time), edge.Before.Cout);
                    Compare("FAULT after", time, At("FAULT", time + Timing.Sequence["74x175"].ClockToQ), edge.After.Fault);
                }
                foreach (Chip chip in chips.Where(chip => chip.Sequential)) VerifyTiming(chip);
                if (period / 2 < Timing.Sequence.Values.Max(spec => spec.ClockWidth))
                    violations.Add($"CLK pulse width {period / 2} ns is too short");

                for (int index = 0; index < cycles.Count; index++)
                {
                    WaveCycle cycle = cycles[index];
                    if (cycle.Probe == WaveProbe.None) continue;
                    double from = index * period, to = (index + 1) * period;
                    var nets = cycle.Probe == WaveProbe.Invalid ? new[] { "BAD0", "WINH" } : new[] { "d0.C5", "C1", "C2" };
                    foreach (string net in nets)
                    {
                        var pulse = Changes(net).Where(change => from < change.Time && change.Time < to).ToArray();
                        if (At(net, from) != 0 || pulse.Length < 2 || pulse[0].Value != 1 ||
                            pulse[pulse.Length - 1].Value != 0 || At(net, to) != 0)
                            mismatches.Add($"{net}: expected a positive pulse between {from} and {to} ns");
                        observations[net] = Array.AsReadOnly(pulse);
                    }
                    if (At("FAULT", from) != 0 || Changes("FAULT").Any(change => change.Time >= from && change.Value == 1))
                        mismatches.Add("FAULT rose during or after the observed pulse");
                }
            }

            private void Compare(string signal, double time, int value, int expected)
            {
                if (value != expected) mismatches.Add($"{time} ns {signal}: expected {expected}, measured {value}");
            }

            private void VerifyTiming(Chip chip)
            {
                SequenceTiming spec = Timing.Sequence[chip.Part];
                Pin clear = chip.Inputs.First(pin => pin.Name == chip.ClearPin);
                double? clearStart = chip.ClearAt(initial[clear.Net]) ? 0d : (double?)null;
                foreach (Transition change in Changes(clear.Net))
                {
                    if (chip.ClearAt(change.Value)) clearStart = change.Time;
                    else if (clearStart.HasValue)
                    {
                        if (change.Time - clearStart.Value < spec.ClearWidth)
                            violations.Add($"{chip.Id}.{clear.Name}: clear pulse too short");
                        clearStart = null;
                    }
                }
                var pins = chip.Inputs.Where(pin => !pin.Clock && !chip.Async(pin.Name) && pin.Net != "VCC" && pin.Net != "GND");
                foreach (var edge in edges)
                {
                    double time = edge.Time;
                    var released = Before(clear.Net, time, change => !chip.ClearAt(change.Value));
                    if (!chip.ClearAt(At(clear.Net, time)) && released.HasValue && time - released.Value.Time < spec.Recovery)
                        violations.Add($"{time} ns {chip.Id}.{clear.Name}: recovery time too short");
                    foreach (Pin pin in pins)
                    {
                        var before = Before(pin.Net, time);
                        if (before.HasValue && time - before.Value.Time < spec.Setup(pin.Name))
                            violations.Add($"{time} ns {chip.Id}.{pin.Name}: setup time too short");
                        if (Changes(pin.Net).Any(change => change.Time >= time &&
                            (change.Time == time || change.Time - time < spec.Hold)))
                            violations.Add($"{time} ns {chip.Id}.{pin.Name}: hold window changed");
                    }
                }
            }
        }

        private sealed class Event
        {
            internal readonly double Time;
            internal readonly string Net;
            internal readonly int Value, Cycle;
            internal readonly bool Injection;

            internal Event(double time, string net, int value, int cycle = -1, bool injection = false)
            {
                Time = time;
                Net = net;
                Value = value;
                Cycle = cycle;
                Injection = injection;
            }
        }
    }
}
