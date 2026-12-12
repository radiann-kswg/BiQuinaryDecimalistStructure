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
// Getsurei assignment: the same fixed tables as model/verify.mjs (literals, not recomputed from the implementation).
int getsurei = 0;
void Same(IEnumerable<int> actual, int[] expected, string context) { Match(actual.ToArray(), expected, context); getsurei++; }
void Rejects(Func<int, int> f, int value, string context)
{
    try { f(value); } catch (ArgumentOutOfRangeException) { getsurei++; return; }
    throw new Exception($"{context}: {value} accepted");
}
int[] five = { 0, 1, 2, 3, 4 }, ten = { 0, 1, 2, 3, 4, 5, 6, 7, 8, 9 };
const string Gyo = "木火土金水", Row = "土水火木金";
Same(DecimalLogic.GetsureiF, new[] { 2, 4, 1, 0, 3 }, "GetsureiF");
Same(DecimalLogic.GetsureiX, new[] { 3, 2, 0, 4, 1 }, "GetsureiX");
if (string.Concat(ten.Select(d => Gyo[DecimalLogic.XToF(DecimalLogic.PackDigit(d) & 7)])) != "土水火木金土水火木金")
    throw new Exception("Getsurei rows");
Same(ten.Select(d => DecimalLogic.XToF(DecimalLogic.PackDigit(d) & 7)), new[] { 2, 4, 1, 0, 3, 2, 4, 1, 0, 3 }, "F of digits");
Same(five.Select(x => DecimalLogic.FToX(DecimalLogic.XToF(x))), five, "X round trip");
Same(five.Select(f => DecimalLogic.XToF(DecimalLogic.FToX(f))), five, "F round trip");
Same(new[] { DecimalLogic.FToX(0), DecimalLogic.PackDigit(5 + DecimalLogic.FToX(0)) }, new[] { 3, 0xB }, "sun wood");
foreach (var f in new Func<int, int>[] { DecimalLogic.XToF, DecimalLogic.FToX, DecimalLogic.GenX, DecimalLogic.OvcX, DecimalLogic.MirX })
    foreach (int value in new[] { -1, 5 }) Rejects(f, value, "phase");
foreach (var f in new Func<int, int>[] { DecimalLogic.GenDigit, DecimalLogic.OvcDigit })
    foreach (int code in new[] { 5, 6, 7, 13, 14, 15, 16, -1 }) Rejects(f, code, "digit");
foreach (var f in new Func<int, int, int>[] { DecimalLogic.RelX, DecimalLogic.WinX, DecimalLogic.LoseX })
{
    Rejects(x => f(x, 0), 5, "pair");
    Rejects(x => f(0, x), -1, "pair");
}
Same(five.Select(DecimalLogic.GenX), new[] { 4, 3, 0, 2, 1 }, "GenX");
Same(five.Select(DecimalLogic.OvcX), new[] { 1, 2, 4, 0, 3 }, "OvcX");
Same(five.Select(DecimalLogic.MirX), new[] { 0, 3, 4, 1, 2 }, "MirX");
int[] Orbit(Func<int, int> f, int digit)
{
    var result = new List<int> { digit };
    for (int i = 0; i < 5; i++) result.Add(DecimalLogic.UnpackDigit(f(DecimalLogic.PackDigit(result[^1]))));
    return result.ToArray();
}
Same(Orbit(DecimalLogic.GenDigit, 8), new[] { 8, 7, 5, 9, 6, 8 }, "generating cycle, sun");
Same(Orbit(DecimalLogic.GenDigit, 3), new[] { 3, 2, 0, 4, 1, 3 }, "generating cycle, moon");
Same(Orbit(DecimalLogic.OvcDigit, 8), new[] { 8, 5, 6, 7, 9, 8 }, "overcoming cycle, sun");
Same(Orbit(DecimalLogic.OvcDigit, 3), new[] { 3, 0, 1, 2, 4, 3 }, "overcoming cycle, moon");
int[][] relX = { new[] { 0, 2, 4, 3, 1 }, new[] { 3, 0, 2, 1, 4 }, new[] { 1, 3, 0, 4, 2 }, new[] { 2, 4, 1, 0, 3 }, new[] { 4, 1, 3, 2, 0 } };
int[][] winX = { new[] { 0, 0, 0, 3, 4 }, new[] { 0, 1, 1, 3, 1 }, new[] { 0, 1, 2, 2, 2 }, new[] { 3, 3, 2, 3, 4 }, new[] { 4, 1, 2, 4, 4 } };
int[][] loseX = { new[] { 0, 1, 2, 0, 0 }, new[] { 1, 1, 2, 1, 4 }, new[] { 2, 2, 2, 3, 4 }, new[] { 0, 1, 3, 3, 3 }, new[] { 0, 4, 4, 3, 4 } };
foreach (int a in five) foreach (int b in five)
    Same(new[] { DecimalLogic.RelX(a, b), DecimalLogic.WinX(a, b), DecimalLogic.LoseX(a, b) },
        new[] { relX[a][b], winX[a][b], loseX[a][b] }, $"pair {a},{b}");
// The same pairs by row name, independent of the X-indexed tables above.
foreach (string pair in new[] { "木火", "火土", "土金", "金水", "水木" })
{
    int a = Row.IndexOf(pair[0]), b = Row.IndexOf(pair[1]);
    Same(new[] { DecimalLogic.GenX(a), DecimalLogic.RelX(a, b), DecimalLogic.RelX(b, a), DecimalLogic.WinX(a, b), DecimalLogic.LoseX(a, b) },
        new[] { b, 1, 4, b, a }, "generating " + pair);
}
foreach (string pair in new[] { "木土", "土水", "水火", "火金", "金木" })
{
    int a = Row.IndexOf(pair[0]), b = Row.IndexOf(pair[1]);
    Same(new[] { DecimalLogic.OvcX(a), DecimalLogic.RelX(a, b), DecimalLogic.RelX(b, a), DecimalLogic.WinX(a, b), DecimalLogic.LoseX(a, b) },
        new[] { b, 2, 3, a, b }, "overcoming " + pair);
}
// Decimal operations stay on X: INC of 8 is 9, generating gives 7, overcoming gives 5; 8+7=15; digit XOR of 8 and 7 is 0.
int P(int d) => DecimalLogic.PackDigit(d);
Same(new[] { DecimalLogic.UnpackDigit(DecimalLogic.AddDigit(P(8), P(1)).Code), DecimalLogic.UnpackDigit(DecimalLogic.GenDigit(P(8))),
    DecimalLogic.UnpackDigit(DecimalLogic.OvcDigit(P(8))) }, new[] { 9, 7, 5 }, "8");
var sum = DecimalLogic.AddDigit(P(8), P(7));
Same(new[] { sum.Code, sum.Carry, DecimalLogic.XorDigit(P(8), P(7)), DecimalLogic.Parity(P(6)) }, new[] { 8, 1, 0, 0 }, "8 and 7, parity of 6");
// 2+5 lines: move bit X of the low five lines to bit f[X] and keep the upper two.
int Lines(int value, IReadOnlyList<int> f) => (value & 0x60) | five.Sum(x => ((value >> x) & 1) << f[x]);
for (int value = 0; value < 128; value++)
    if (DecimalLogic.ValidLines(Lines(value, DecimalLogic.GetsureiF)) != DecimalLogic.ValidLines(value)) throw new Exception("Getsurei line validity");
getsurei++;
int[] positive = { 0x24, 0x30, 0x22, 0x21, 0x28, 0x44, 0x50, 0x42, 0x41, 0x48 };   // bit0 wood, fire, earth, metal, water, moon, bit6 sun
int[] negative = { 0x5B, 0x4F, 0x5D, 0x5E, 0x57, 0x3B, 0x2F, 0x3D, 0x3E, 0x37 };   // Issue #2
Same(negative.Select(value => value ^ 0x7F), positive, "line tables");
Same(ten.Select(d => Lines(Gates.DisplayLines(P(d)) ^ 0x7F, DecimalLogic.GetsureiF) ^ 0x7F), negative, "Getsurei display lines");
Same(new[] { Gates.DisplayLines(P(8)) }, new[] { 0x37 }, "existing display lines");
if (ten.Select(d => Lines(Gates.DisplayLines(P(d)) ^ 0x7F, DecimalLogic.GetsureiX) ^ 0x7F).SequenceEqual(negative))
    throw new Exception("Inverse line permutation not detected");
getsurei++;
// Display outlet in Gates: agrees with the local permutation, round-trips, keeps LinesOk, and rejects out-of-range input.
for (int value = 0; value < 128; value++)
{
    if (Gates.GetsureiLines(value) != Lines(value, DecimalLogic.GetsureiF) || Gates.GetsureiLinesIn(Gates.GetsureiLines(value)) != value
        || Gates.GetsureiLines(Gates.GetsureiLinesIn(value)) != value || Gates.LinesOk(Gates.GetsureiLines(value)) != Gates.LinesOk(value))
        throw new Exception("Getsurei outlet " + value);
}
getsurei++;
Same(ten.Select(d => Gates.GetsureiDisplayLines(P(d))), negative, "GetsureiDisplayLines");
Same(ten.Select(d => Gates.GetsureiLinesIn(negative[d])), ten.Select(d => Gates.DisplayLines(P(d))).ToArray(), "GetsureiLinesIn");
Same(ten.Select(d => Gates.DisplayLines(P(d))), new[] { 0x5E, 0x5D, 0x5B, 0x57, 0x4F, 0x3E, 0x3D, 0x3B, 0x37, 0x2F }, "existing display lines");
Same(new[] { Gates.GetsureiLines(0x7F), Gates.LinesOk(0x7F) }, new[] { 0x7F, 0 }, "blank display");
foreach (var f in new Func<int, int>[] { Gates.GetsureiLines, Gates.GetsureiLinesIn })
    foreach (int value in new[] { 128, -1, 0x80 | Gates.DisplayLines(0) }) Rejects(f, value, "lines");
foreach (int code in new[] { 5, 6, 7, 13, 14, 15, 16, -1 }) Rejects(Gates.GetsureiDisplayLines, code, "display code");
if (ten.Select(d => Gates.GetsureiLines(Gates.GetsureiDisplayLines(P(d)))).SequenceEqual(negative)) throw new Exception("Double permutation not detected");
getsurei++;
var showCard = CardCircuit.LoadCard("show");
string[] lampNets = { "GL_WOOD_n", "GL_FIRE_n", "GL_EARTH_n", "GL_METAL_n", "GL_WATER_n", "GL_MOON_n", "GL_SUN_n" };
int shows = 0;
for (int i = 0; i < 128; i++)
{
    int code = i & 15, valid = (i >> 4) & 1, lok = (i >> 5) & 1, shxN = (i >> 6) & 1;
    var net = showCard.Settle(new Dictionary<string, int>
    {
        ["S_Y"] = (code >> 3) & 1, ["S_X2"] = (code >> 2) & 1, ["S_X1"] = (code >> 1) & 1, ["S_X0"] = code & 1,
        ["VALID"] = valid, ["LOK"] = lok, ["SHX_n"] = shxN
    });
    var model = Gates.ShowOut(code, valid, lok, shxN);
    int lamps = lampNets.Select((label, index) => net[label] << index).Sum();
    bool legal = (code & 7) <= 4, lit = valid == 1 && lok == 1 && shxN == 0 && legal;
    Match(new[] { lamps, net["AOK"], net["SH_n"], net["DERR_n"] }, new[] { model.LampsN, model.Aok, model.ShN, model.DerrN }, "show card");
    if (lamps != (lit ? negative[(code >> 3) * 5 + (code & 7)] : 0x7F) || model.Aok != (legal ? 1 : 0)) throw new Exception("show lamps " + i);
    shows++;
}
Same(ten.Select(d => Gates.ShowOut(P(d), 1).LampsN), negative, "ShowOut");
Console.WriteLine($"{waves} waveforms and {transitions} transitions match JavaScript, {getsurei} getsurei checks, {shows} show states");
