using RadianN.BiQuinary;
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;

using var vectors = JsonDocument.Parse(File.ReadAllText(args[0]));
var tests = vectors.RootElement;
static int[] ToInts(JsonElement value) => value.EnumerateArray().Select(element => element.GetInt32()).ToArray();
static Dictionary<string, int> IntMap(JsonElement value) => value.EnumerateObject()
    .ToDictionary(element => element.Name, element => element.Value.GetInt32());
static void Match(int[] actual, int[] expected, string context)
{
    if (!actual.SequenceEqual(expected)) throw new Exception($"{context}: {string.Join(",", actual)} != {string.Join(",", expected)}");
}

foreach (var vector in tests.GetProperty("digit").EnumerateArray())
{
    var input = ToInts(vector[0]);
    var result = DecimalLogic.AddDigit(input[0], input[1], input[2]);
    Match(new[] { result.Code, result.HalfCarry, result.Carry }, ToInts(vector[1]), "AddDigit");
}
foreach (var vector in tests.GetProperty("slices").EnumerateArray())
{
    var v = ToInts(vector[0]);
    var result = Gates.DigitSlice(v[0], v[1], v[2], v[3], v[4], v[5], v[6]);
    Match(new[] { result.Code, result.C5, result.Cout, result.Parity }, ToInts(vector[1]), "DigitSlice");
}
var lineCheck = CardCircuit.LoadCard("check");
foreach (var vector in tests.GetProperty("display").EnumerateArray())
{
    var input = IntMap(vector[0]);
    if (lineCheck.Settle(input)["LFREQ_n"] != vector[1].GetInt32()) throw new Exception("Line check");
    string[] labels = { "LX_WOOD_n", "LX_FIRE_n", "LX_EARTH_n", "LX_METAL_n", "LX_WATER_n", "LY_MOON_n", "LY_SUN_n" };
    if (Gates.LinesOk(labels.Select((label, index) => input[label] << index).Sum()) != vector[1].GetInt32())
        throw new Exception("Line check function");
}
var card = CardCircuit.LoadUnit(2);
var state = new Dictionary<string, int>();
foreach (var vector in tests.GetProperty("unitSteps").EnumerateArray())
{
    var output = card.Tick(IntMap(vector.GetProperty("inputs")), state);
    foreach (var expected in IntMap(vector.GetProperty("nets")))
        if (output[expected.Key] != expected.Value) throw new Exception("Card net " + expected.Key);
    foreach (var expected in IntMap(vector.GetProperty("state")))
        if (state[expected.Key] != expected.Value) throw new Exception("Card storage " + expected.Key);
}

foreach (var vector in tests.GetProperty("wire").EnumerateArray())
{
    double level = Wire5.Level(Wire5.Tx(vector[0].GetInt32()), Enumerable.Repeat(Wire5.DriverResistance, 6).ToArray(), Wire5.Termination);
    if (Math.Abs(level - vector[1].GetDouble()) > 1e-12) throw new Exception("Wire5 level");
    var sampled = Wire5.Rx(level, Wire5.Taps(Wire5.Ladder));
    Match(new[] { sampled.LinesN, sampled.Bad }, ToInts(vector[2]), "Wire5");
}
foreach (var vector in tests.GetProperty("timings").EnumerateArray())
{
    int[] values = ToInts(vector);
    var timing = Timing.Calculate(values[0]);
    Match(new[] { timing.Register.Nanoseconds, timing.External.Nanoseconds }, values.Skip(1).ToArray(), "Timing");
}

static int OptionalInt(JsonElement value, string field, int fallback) =>
    value.TryGetProperty(field, out var found) ? found.GetInt32() : fallback;

int transitions = 0, waves = 0;
foreach (var vector in tests.GetProperty("waves").EnumerateArray())
{
    string name = vector.GetProperty("name").GetString();
    var cycles = vector.GetProperty("cycles").EnumerateArray().Select(cycle =>
    {
        var b = ToInts(cycle.GetProperty("b"));
        var skew = cycle.TryGetProperty("skew", out var skewMap) ? IntMap(skewMap) : null;
        var inject = cycle.TryGetProperty("inject", out var faultMap)
            ? IntMap(faultMap).ToDictionary(entry => int.Parse(entry.Key), entry => entry.Value) : null;
        var probe = cycle.TryGetProperty("probe", out var probeName)
            ? (probeName.GetString() == "invalid" ? WaveProbe.Invalid : WaveProbe.Carry) : WaveProbe.None;
        return new WaveCycle(b[0], b[1], cycle.GetProperty("load_n").GetInt32(), OptionalInt(cycle, "rcin", 1), skew, inject, probe);
    }).ToArray();
    var wave = Waveform.Simulate(cycles, vector.GetProperty("period").GetInt32());
    Match(new[] { wave.Edges, wave.Mismatches.Count, wave.Violations.Count },
        new[] { vector.GetProperty("edges").GetInt32(), vector.GetProperty("mismatches").GetInt32(), vector.GetProperty("violations").GetInt32() }, name);
    var expected = vector.GetProperty("transitions");
    if (expected.EnumerateObject().Count() != wave.Transitions.Count) throw new Exception(name + ": different net count");
    foreach (var entry in expected.EnumerateObject())
    {
        var actual = wave.Transitions[entry.Name];
        if (entry.Value.GetArrayLength() != actual.Count) throw new Exception($"{name}: {entry.Name} transition count");
        int i = 0;
        foreach (var edge in entry.Value.EnumerateArray())
        {
            if (edge.GetProperty("t").GetDouble() != actual[i].Time || edge.GetProperty("v").GetInt32() != actual[i].Value)
                throw new Exception($"{name}: {entry.Name} transition {i}");
            i++;
            transitions++;
        }
    }
    waves++;
}
Console.WriteLine($"{waves} waveforms and {transitions} transitions match JavaScript");
