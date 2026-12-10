using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Linq;

namespace RadianN.BiQuinary
{
    public sealed class TimingResult
    {
        public TimingPath Register { get; }
        public TimingPath External { get; }
        public IReadOnlyDictionary<string, int> Fanout { get; }

        internal TimingResult(TimingPath register, TimingPath external, Dictionary<string, int> fanout)
        {
            Register = register;
            External = external;
            Fanout = new ReadOnlyDictionary<string, int>(fanout);
        }
    }

    public sealed class TimingPath
    {
        public string Pin { get; }
        public string Net { get; }
        public int Nanoseconds { get; }
        public IReadOnlyList<string> Trace { get; }

        internal TimingPath(string pin, string net, int nanoseconds, List<string> trace)
        {
            Pin = pin;
            Net = net;
            Nanoseconds = nanoseconds;
            Trace = trace.AsReadOnly();
        }
    }

    public static class Timing
    {
        private static readonly Dictionary<string, int> Delays = CardData.Delays
            .Select(row => row.Split('|')).ToDictionary(row => string.Join("|", row.Take(3)), row => int.Parse(row[3]));

        internal static readonly IReadOnlyDictionary<string, SequenceTiming> Sequence = CardData.Sequence
            .Select(row => row.Split('|')).ToDictionary(row => row[0], row => new SequenceTiming(row.Skip(1).Select(int.Parse).ToArray()));

        public static TimingResult Calculate(int digits = 2)
        {
            var circuit = CardCircuit.LoadUnit(digits);
            var registers = circuit.Chips.Where(chip => chip.Sequential).ToArray();
            var comb = circuit.Chips.Where(chip => !chip.Sequential).ToArray();
            var fanout = circuit.Chips.SelectMany(chip => chip.Inputs).Select(pin => pin.Net)
                .Where(net => net != null && net != "VCC" && net != "GND")
                .GroupBy(net => net).ToDictionary(group => group.Key, group => group.Count());

            TimingPath Analyze(bool fromRegister)
            {
                var at = new Dictionary<string, int>();
                var via = new Dictionary<string, (string Label, string Source)>();
                if (fromRegister)
                {
                    foreach (Chip chip in registers)
                        foreach (Pin pin in chip.Outputs)
                        {
                            at[pin.Net] = Sequence[chip.Part].ClockToQ;
                            via[pin.Net] = (chip.Id + " CLK→" + pin.Name, null);
                        }
                }
                else
                {
                    foreach (string net in circuit.ExternalInputs.Where(net => net != "CLK" && net != "RCIN"))
                    {
                        at[net] = 0;
                        via[net] = (net, null);
                    }
                }

                for (int pass = 0; ; pass++)
                {
                    if (pass > comb.Length + 1) throw new InvalidOperationException("Timing paths did not settle");
                    bool changed = false;
                    foreach (Chip chip in comb)
                        foreach (Pin output in chip.Outputs)
                            foreach (Pin input in chip.Inputs)
                            {
                                if (input.Net == null || !at.TryGetValue(input.Net, out int arrival) ||
                                    !TryDelay(chip, input, output, out int delay)) continue;
                                int time = arrival + delay;
                                if (at.TryGetValue(output.Net, out int old) && time <= old) continue;
                                at[output.Net] = time;
                                via[output.Net] = ($"{chip.Id} {input.Net}→{output.Net}", input.Net);
                                changed = true;
                            }
                    if (!changed) break;
                }

                var worst = registers.SelectMany(chip => chip.Inputs
                    .Where(pin => pin.Net != null && at.ContainsKey(pin.Net) && !pin.Name.Contains("CLR") && !pin.Name.Contains("CK"))
                    .Select(pin => (Pin: chip.Id + "." + pin.Name, pin.Net, Need: at[pin.Net] + Sequence[chip.Part].Setup(pin.Name))))
                    .OrderByDescending(path => path.Need).First();
                var trace = new List<string>();
                for (string net = worst.Net; net != null; net = via[net].Source)
                    trace.Add($"{via[net].Label} @{at[net]}");
                trace.Reverse();
                return new TimingPath(worst.Pin, worst.Net, worst.Need, trace);
            }

            return new TimingResult(Analyze(true), Analyze(false), fanout);
        }

        internal static bool TryDelay(Chip chip, Pin input, Pin output, out int delay) =>
            Delays.TryGetValue(chip.Part + "|" + input.Name + "|" + output.Name, out delay);
    }

    internal sealed class SequenceTiming
    {
        internal readonly int ClockToQ, ClearToQ, Recovery, ClearWidth, ClockWidth, Hold, DataSetup, GateSetup;

        internal SequenceTiming(int[] values)
        {
            ClockToQ = values[0];
            ClearToQ = values[1];
            Recovery = values[2];
            ClearWidth = values[3];
            ClockWidth = values[4];
            Hold = values[5];
            DataSetup = values[6];
            GateSetup = values[7];
        }

        internal int Setup(string pin) => pin.Contains("G") ? GateSetup : DataSetup;
    }
}
