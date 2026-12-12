using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Linq;

namespace RadianN.BiQuinary
{
    public sealed class CardInstance
    {
        public string Card { get; }
        public string Name { get; }
        public IReadOnlyDictionary<string, string> Nets { get; }

        public CardInstance(string card, string name = "", IReadOnlyDictionary<string, string> nets = null)
        {
            if (string.IsNullOrEmpty(card)) throw new ArgumentException("Card name is required", nameof(card));
            Card = card;
            Name = name ?? throw new ArgumentNullException(nameof(name));
            Nets = new ReadOnlyDictionary<string, string>(nets == null
                ? new Dictionary<string, string>()
                : nets.ToDictionary(x => x.Key, x => x.Value, StringComparer.Ordinal));
        }

        internal string Global(string net)
        {
            if (Nets.TryGetValue(net, out string mapped)) return mapped;
            return net == "VCC" || net == "GND" || net == "CLK" || Name.Length == 0 ? net : Name + "." + net;
        }
    }

    public sealed class CardCircuit
    {
        internal static readonly string[] Bits = { "Y", "X2", "X1", "X0" };
        private static readonly string[] Lines = { "LY_MOON_n", "LY_SUN_n", "LX_WOOD_n", "LX_FIRE_n",
            "LX_EARTH_n", "LX_METAL_n", "LX_WATER_n" };

        private static readonly Dictionary<string, string[][]> Components = CardData.Components
            .Select(row => row.Split('|')).GroupBy(row => row[0])
            .ToDictionary(group => group.Key, group => group.ToArray());
        private static readonly Dictionary<string, string[][]> PinDefinitions = CardData.Pins
            .Select(row => row.Split('|')).GroupBy(row => row[0])
            .ToDictionary(group => group.Key, group => group.ToArray());

        private readonly Dictionary<string, int> pull = new Dictionary<string, int>();
        private readonly Dictionary<string, Chip> drivers = new Dictionary<string, Chip>();
        internal IReadOnlyList<Chip> Chips { get; }
        public IReadOnlyList<string> ExternalInputs { get; }

        public static CardCircuit LoadCard(string card) => new CardCircuit(new[] { new CardInstance(card) });
        public static CardCircuit LoadUnit(int digits) => new CardCircuit(UnitCards(digits));

        public static IReadOnlyList<CardInstance> UnitCards(int digits)
        {
            if (digits < 1 || digits > 4) throw new ArgumentOutOfRangeException(nameof(digits));
            var instances = new List<CardInstance>();
            for (int i = 0; i < digits; i++)
            {
                var digit = new Dictionary<string, string>
                {
                    ["CIN"] = i == 0 ? "K" : "C" + i,
                    ["COUT"] = "C" + (i + 1),
                    ["BAD"] = "BAD" + i, ["K"] = "K", ["MIR"] = "MIR", ["INV"] = "INV", ["CE"] = "CE"
                };
                var cell = new Dictionary<string, string>
                {
                    ["BAD"] = "BAD" + i, ["FREQ_n"] = $"FREQ{i}_n",
                    ["LOAD_n"] = "LOAD_n", ["WINH"] = "WINH", ["CLR"] = "CLR"
                };
                foreach (string bit in Bits)
                {
                    digit["A_" + bit] = $"Q{i}_{bit}";
                    digit["B_" + bit] = $"B{i}_{bit}";
                    digit["R_" + bit] = $"R{i}_{bit}";
                    cell["Q_" + bit] = $"Q{i}_{bit}";
                    cell["D_" + bit] = $"R{i}_{bit}";
                }
                foreach (string line in Lines) cell[line] = $"L{i}_{line}";
                instances.Add(new CardInstance("digit", "d" + i, digit));
                instances.Add(new CardInstance("cell", "c" + i, cell));
            }
            var common = new[] { "FREQ0_n", "FREQ1_n", "FREQ2_n", "FREQ3_n", "WINH", "CLR", "FAULT", "RCIN" };
            instances.Add(new CardInstance("common", "m", common.ToDictionary(value => value)));
            return instances.AsReadOnly();
        }

        public CardCircuit(IEnumerable<CardInstance> instances)
        {
            if (instances == null) throw new ArgumentNullException(nameof(instances));
            var chips = new List<Chip>();
            var identities = new HashSet<string>();
            foreach (CardInstance instance in instances)
            {
                if (!identities.Add(instance.Name)) throw new ArgumentException("Duplicate card: " + instance.Name);
                if (!Components.TryGetValue(instance.Card, out var components))
                    throw new ArgumentException("Unknown card: " + instance.Card);

                foreach (string[] component in components)
                {
                    var pins = component.Skip(3).Select(pair => pair.Split(new[] { '=' }, 2))
                        .ToDictionary(pair => pair[0], pair => pair[1]);
                    string part = component[2];
                    if (part == "R" || part == "RN")
                    {
                        var nets = pins.OrderBy(pin => int.Parse(pin.Key)).Select(pin => instance.Global(pin.Value)).ToArray();
                        foreach (string other in nets.Skip(1))
                        {
                            if (nets[0] == "VCC" || nets[0] == "GND") pull[other] = nets[0] == "VCC" ? 1 : 0;
                            if (other == "VCC" || other == "GND") pull[nets[0]] = other == "VCC" ? 1 : 0;
                        }
                        continue;
                    }

                    var pinout = PinDefinitions[part].Select(row => new Pin(row[2],
                        pins[row[1]] == "NC" ? null : instance.Global(pins[row[1]]), row[3], row[4] == "1")).ToArray();
                    var chip = new Chip(instance.Name + "." + component[1], part, pinout);
                    if (chip.Inputs.Any(pin => pin.Clock && pin.Net != "CLK"))
                        throw new ArgumentException(chip.Id + " does not use the shared CLK");
                    chips.Add(chip);
                    foreach (Pin pin in chip.Outputs)
                    {
                        if (drivers.ContainsKey(pin.Net)) throw new ArgumentException("Multiple outputs drive " + pin.Net);
                        drivers.Add(pin.Net, chip);
                    }
                }
            }
            if (chips.Count == 0) throw new ArgumentException("At least one card is required", nameof(instances));

            var ordered = new List<Chip>();
            var visited = new HashSet<Chip>();
            void Visit(Chip chip)
            {
                if (!visited.Add(chip)) return;
                foreach (Pin pin in chip.Inputs)
                    if ((!chip.Sequential || chip.Async(pin.Name)) && pin.Net != null &&
                        drivers.TryGetValue(pin.Net, out Chip dependency)) Visit(dependency);
                ordered.Add(chip);
            }
            foreach (Chip chip in chips) Visit(chip);
            Chips = ordered.AsReadOnly();
            ExternalInputs = Array.AsReadOnly(chips.SelectMany(chip => chip.Inputs).Select(pin => pin.Net)
                .Where(net => net != null && net != "VCC" && net != "GND" && !drivers.ContainsKey(net))
                .Distinct().OrderBy(net => net, StringComparer.Ordinal).ToArray());
        }

        public IReadOnlyDictionary<string, int> Settle(IReadOnlyDictionary<string, int> inputs,
            IDictionary<string, int> state = null) => new ReadOnlyDictionary<string, int>(Evaluate(inputs, state));

        public IReadOnlyDictionary<string, int> Tick(IReadOnlyDictionary<string, int> inputs,
            IDictionary<string, int> state)
        {
            if (state == null) throw new ArgumentNullException(nameof(state));
            var candidate = new Dictionary<string, int>(state);
            var before = Evaluate(inputs, candidate);
            foreach (Chip chip in Chips.Where(chip => chip.Sequential))
            {
                var pins = chip.Read(before);
                candidate[chip.Id] = chip.Cleared(pins) ? 0 : chip.Capture(pins, Value(candidate, chip.Id));
            }
            Evaluate(inputs, candidate);
            foreach (var entry in candidate) state[entry.Key] = entry.Value;
            return new ReadOnlyDictionary<string, int>(before);
        }

        internal Dictionary<string, int> Evaluate(IReadOnlyDictionary<string, int> inputs, IDictionary<string, int> state)
        {
            if (inputs == null) throw new ArgumentNullException(nameof(inputs));
            var net = new Dictionary<string, int>(pull) { ["GND"] = 0, ["VCC"] = 1 };
            foreach (var entry in inputs)
            {
                if (drivers.ContainsKey(entry.Key) || entry.Key == "GND" || entry.Key == "VCC")
                    throw new ArgumentException("Input is already driven: " + entry.Key, nameof(inputs));
                DecimalLogic.CheckBit(entry.Value, nameof(inputs));
                net[entry.Key] = entry.Value;
            }
            for (int pass = 0; pass <= Chips.Count + 1; pass++)
            {
                bool changed = false;
                foreach (Chip chip in Chips)
                {
                    var input = chip.Read(net);
                    int stored = state == null ? 0 : Value(state, chip.Id);
                    var output = chip.Output(input, chip.Cleared(input) ? 0 : stored);
                    foreach (Pin pin in chip.Outputs)
                    {
                        int value = output[pin.Name];
                        if (net.TryGetValue(pin.Net, out int existing) && existing == value) continue;
                        net[pin.Net] = value;
                        changed = true;
                    }
                }
                if (changed) continue;
                foreach (Chip chip in Chips)
                    foreach (Pin pin in chip.Inputs)
                        if (pin.Net == null || !net.ContainsKey(pin.Net))
                            throw new ArgumentException(chip.Id + ": no driver for " + pin.Net, nameof(inputs));
                if (state != null)
                    foreach (Chip chip in Chips.Where(chip => chip.Sequential && chip.Cleared(chip.Read(net))))
                        state[chip.Id] = 0;
                return net;
            }
            throw new InvalidOperationException("Card circuit did not settle");
        }

        private static int Value(IDictionary<string, int> values, string key) =>
            values.TryGetValue(key, out int value) ? value : 0;
    }

    internal sealed class Pin
    {
        internal readonly string Name, Net, Direction;
        internal readonly bool Clock;

        internal Pin(string name, string net, string direction, bool clock)
        {
            Name = name;
            Net = net;
            Direction = direction;
            Clock = clock;
        }
    }

    internal sealed class Chip
    {
        private static readonly string[] Data = Names("", "D");
        private static readonly string[] Q = Names("", "Q");
        private static readonly string[] Qn = Names("~{", "Q}");
        private static readonly string[] A4 = { "A0", "A1", "A2", "A3" };
        private static readonly string[] B4 = { "B0", "B1", "B2", "B3" };
        private static readonly string[] S4 = { "S0", "S1", "S2", "S3" };
        private static readonly string[] Address3 = { "A", "B", "C" };
        private static readonly string[] EncoderInputs = Enumerable.Range(0, 8).Select(i => "~{" + i + "}").ToArray();
        private static readonly string[] ComparedP = Enumerable.Range(0, 8).Select(i => "P" + i).ToArray();
        private static readonly string[] ComparedQ = Enumerable.Range(0, 8).Select(i => "Q" + i).ToArray();

        internal readonly string Id, Part;
        internal readonly Pin[] Inputs, Outputs;
        internal bool Sequential => Part == "74x173" || Part == "74x175";

        internal Chip(string id, string part, Pin[] pins)
        {
            Id = id;
            Part = part;
            Inputs = pins.Where(pin => pin.Direction == "input").ToArray();
            Outputs = pins.Where(pin => pin.Net != null && (pin.Direction == "output" || pin.Direction == "tri_state")).ToArray();
        }

        internal string ClearPin => Part == "74x173" ? "CLR" : "~{CLR}";
        internal bool ClearAt(int value) => value == (Part == "74x173" ? 1 : 0);

        internal bool Async(string pin) => Sequential &&
            (pin == ClearPin || (Part == "74x173" && (pin == "~{M}" || pin == "~{N}")));

        internal bool Cleared(Dictionary<string, int> values) => Sequential && ClearAt(values[ClearPin]);

        internal int Capture(Dictionary<string, int> values, int q) =>
            Part == "74x173" && (values["~{G1}"] | values["~{G2}"]) != 0 ? q : Word(values, Data);

        internal Dictionary<string, int> Read(Dictionary<string, int> nets) =>
            Inputs.ToDictionary(pin => pin.Name, pin => pin.Net != null && nets.TryGetValue(pin.Net, out int bit) ? bit : 0);

        internal Dictionary<string, int> Output(Dictionary<string, int> v, int stored = 0)
        {
            var output = new Dictionary<string, int>();
            switch (Part)
            {
                case "74x86": Quad(v, output, (a, b) => a ^ b); break;
                case "74x08": Quad(v, output, (a, b) => a & b); break;
                case "74x32": Quad(v, output, (a, b) => a | b); break;
                case "74x02": Quad(v, output, Gates.Nor); break;
                case "74x14":
                    for (int i = 1; i <= 6; i++) output[i + "Y"] = 1 ^ v[i + "A"];
                    break;
                case "74x283":
                    var full = Gates.Hc283(Word(v, A4), Word(v, B4), v["CIN"]);
                    Bits(output, S4, full.Sum);
                    output["COUT"] = full.Carry;
                    break;
                case "74x138":
                    int decode = Gates.Hc138(Word(v, Address3), v["G1"], v["~{G2A}"], v["~{G2B}"]);
                    for (int i = 0; i < 8; i++) output["~{Y" + i + "}"] = Gates.Bit(decode, i);
                    break;
                case "74x139":
                    for (int side = 1; side <= 2; side++)
                    {
                        int half = Gates.Hc139(v[side + "A"] | (v[side + "B"] << 1), v["~{" + side + "G}"]);
                        for (int i = 0; i < 4; i++) output[$"~{{{side}Y{i}}}"] = Gates.Bit(half, i);
                    }
                    break;
                case "74x148":
                    var encoded = Gates.Hc148(Word(v, EncoderInputs), v["~{EI}"]);
                    for (int i = 0; i < 3; i++) output["~{A" + i + "}"] = Gates.Bit(encoded.AddressN, i);
                    output["~{GS}"] = encoded.GroupSelectN;
                    output["~{EO}"] = encoded.EnableOutN;
                    break;
                case "74x541":  // Hi-Z is read as 1: these cards only sink LED cathodes, so Hi-Z means the lamp is off
                    for (int i = 1; i <= 8; i++) output["Y" + i] = v["~{OE1}"] | v["~{OE2}"] | v["A" + i];
                    break;
                case "74x688":
                    output["~{P=Q}"] = Gates.Hc688(Word(v, ComparedP), Word(v, ComparedQ), v["~{OE}"]);
                    break;
                case "74x173":
                    if ((v["~{M}"] | v["~{N}"]) != 0) throw new InvalidOperationException("74x173 output enables must be low");
                    Bits(output, Q, stored);
                    break;
                case "74x175": Bits(output, Q, stored); Bits(output, Qn, ~stored); break;
                default: throw new InvalidOperationException("Missing model for " + Part);
            }
            return output;
        }

        private static string[] Names(string prefix, string suffix) =>
            Enumerable.Range(1, 4).Select(i => prefix + i + suffix).ToArray();

        private static void Quad(Dictionary<string, int> v, Dictionary<string, int> output, Func<int, int, int> gate)
        {
            for (int i = 1; i <= 4; i++) output[i + "Y"] = gate(v[i + "A"], v[i + "B"]);
        }

        private static int Word(Dictionary<string, int> values, string[] pins)
        {
            int word = 0;
            for (int i = 0; i < pins.Length; i++) word |= values[pins[i]] << i;
            return word;
        }

        private static void Bits(Dictionary<string, int> values, string[] pins, int word)
        {
            for (int i = 0; i < pins.Length; i++) values[pins[i]] = Gates.Bit(word, i);
        }
    }
}
