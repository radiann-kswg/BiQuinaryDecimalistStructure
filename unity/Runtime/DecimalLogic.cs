using System;
using System.Collections.Generic;
using System.Linq;

namespace RadianN.BiQuinary
{
    public static class DecimalLogic
    {
        public static int PackDigit(int digit)
        {
            if (digit < 0 || digit > 9) throw new ArgumentOutOfRangeException(nameof(digit));
            return (digit >= 5 ? 8 : 0) | (digit % 5);
        }

        public static int UnpackDigit(int code)
        {
            CheckCode(code, nameof(code));
            if ((code & 7) > 4) throw new ArgumentOutOfRangeException(nameof(code), "Invalid compact digit");
            return 5 * (code >> 3) + (code & 7);
        }

        public static bool ValidLines(int lines)
        {
            int y = lines >> 5, x = lines & 31;
            return (y == 1 || y == 2) && x != 0 && (x & (x - 1)) == 0;
        }

        public static (int Code, int HalfCarry, int Carry) AddDigit(int a, int b, int carryIn = 0)
        {
            UnpackDigit(a);
            UnpackDigit(b);
            CheckBit(carryIn, nameof(carryIn));
            int quinarySum = (a & 7) + (b & 7) + carryIn;
            int halfCarry = quinarySum >= 5 ? 1 : 0;
            int binarySum = (a >> 3) + (b >> 3) + halfCarry;
            return (((binarySum & 1) << 3) | (quinarySum - 5 * halfCarry), halfCarry, binarySum >> 1);
        }

        public static int XorDigit(int a, int b)
        {
            UnpackDigit(a);
            UnpackDigit(b);
            return ((a ^ b) & 8) | Add5(a & 7, b & 7);
        }

        public static int Parity(int code)
        {
            UnpackDigit(code);
            return (code >> 3) ^ (code & 1);
        }

        public static int Add5(int a, int b) => (Phase(a) + Phase(b)) % 5;
        public static int Rel5(int a, int b) => (Phase(b) - Phase(a) + 5) % 5;
        public static int Mul5(int a, int b) => (Phase(a) * Phase(b)) % 5;
        public static int Mir5(int x) => 4 - Phase(x);
        public static int Win5(int a, int b) => Rel5(a, b) % 2 == 1 ? b : a;
        public static int Lose5(int a, int b) => Rel5(a, b) % 2 == 1 ? a : b;

        // Getsurei (Liji "Yueling") assignment: remainder X = 0..4 reads earth, water, fire, wood, metal.
        // F is the generating-order index (wood 0, fire 1, earth 2, metal 3, water 4) used by the *5 operations.
        // Decimal addition, XorDigit and Parity keep using X. See docs/ARCHITECTURE.md.
        public static IReadOnlyList<int> GetsureiF { get; } = Array.AsReadOnly(new[] { 2, 4, 1, 0, 3 });
        public static IReadOnlyList<int> GetsureiX { get; } = Array.AsReadOnly(new[] { 3, 2, 0, 4, 1 });
        public static int XToF(int x) => GetsureiF[Phase(x)];
        public static int FToX(int f) => GetsureiX[Phase(f)];
        public static int GenX(int x) => FToX((XToF(x) + 1) % 5);
        public static int OvcX(int x) => FToX((XToF(x) + 2) % 5);
        public static int RelX(int a, int b) => Rel5(XToF(a), XToF(b));
        public static int WinX(int a, int b) => FToX(Win5(XToF(a), XToF(b)));
        public static int LoseX(int a, int b) => FToX(Lose5(XToF(a), XToF(b)));
        public static int MirX(int x) => FToX(Mir5(XToF(x)));

        public static int GenDigit(int code)
        {
            UnpackDigit(code);
            return (code & 8) | GenX(code & 7);
        }

        public static int OvcDigit(int code)
        {
            UnpackDigit(code);
            return (code & 8) | OvcX(code & 7);
        }

        private static int Phase(int x)
        {
            if (x < 0 || x > 4) throw new ArgumentOutOfRangeException(nameof(x));
            return x;
        }

        internal static void CheckBit(int value, string name)
        {
            if (value != 0 && value != 1) throw new ArgumentOutOfRangeException(name);
        }

        internal static void CheckCode(int value, string name)
        {
            if (value < 0 || value > 15) throw new ArgumentOutOfRangeException(name);
        }
    }

    public sealed class UnitState
    {
        public IReadOnlyList<int> Q { get; }
        public int Sync1 { get; }
        public int Run { get; }
        public int Fault { get; }

        public UnitState(IEnumerable<int> q, int sync1 = 0, int run = 0, int fault = 0)
        {
            if (q == null) throw new ArgumentNullException(nameof(q));
            var digits = q.ToArray();
            if (digits.Length == 0) throw new ArgumentException("At least one digit is required", nameof(q));
            foreach (int code in digits) DecimalLogic.CheckCode(code, nameof(q));
            DecimalLogic.CheckBit(sync1, nameof(sync1));
            DecimalLogic.CheckBit(run, nameof(run));
            DecimalLogic.CheckBit(fault, nameof(fault));
            Q = Array.AsReadOnly(digits);
            Sync1 = sync1;
            Run = run;
            Fault = fault;
        }
    }

    public sealed class UnitInput
    {
        public IReadOnlyList<int> B { get; }
        public int Mir { get; }
        public int Inv { get; }
        public int Ce { get; }
        public int K { get; }
        public int PorN { get; }
        public int LoadN { get; }

        public UnitInput(IEnumerable<int> b, int mir = 0, int inv = 0, int ce = 1, int k = 0,
            int porN = 1, int loadN = 0)
        {
            if (b == null) throw new ArgumentNullException(nameof(b));
            var digits = b.ToArray();
            if (digits.Length == 0) throw new ArgumentException("At least one digit is required", nameof(b));
            foreach (int code in digits) DecimalLogic.CheckCode(code, nameof(b));
            DecimalLogic.CheckBit(mir, nameof(mir));
            DecimalLogic.CheckBit(inv, nameof(inv));
            DecimalLogic.CheckBit(ce, nameof(ce));
            DecimalLogic.CheckBit(k, nameof(k));
            DecimalLogic.CheckBit(porN, nameof(porN));
            DecimalLogic.CheckBit(loadN, nameof(loadN));
            B = Array.AsReadOnly(digits);
            Mir = mir;
            Inv = inv;
            Ce = ce;
            K = k;
            PorN = porN;
            LoadN = loadN;
        }
    }

    public sealed class UnitOutput
    {
        public IReadOnlyList<int> Q { get; }
        public IReadOnlyList<int> R { get; }
        public int Cout { get; }
        public IReadOnlyList<int> LinesN { get; }
        public int Winh { get; }
        public int Clr { get; }
        public int Fault { get; }

        internal UnitOutput(int[] q, int[] r, int cout, int[] lines, int winh, int clr, int fault)
        {
            Q = Array.AsReadOnly(q);
            R = Array.AsReadOnly(r);
            Cout = cout;
            LinesN = Array.AsReadOnly(lines);
            Winh = winh;
            Clr = clr;
            Fault = fault;
        }
    }

    public static class Gates
    {
        internal static int Bit(int value, int position) => (value >> position) & 1;
        internal static int Nor(int a, int b) => 1 ^ (a | b);

        public static (int Sum, int Carry) Hc283(int a, int b, int c0)
        {
            int sum = (a & 15) + (b & 15) + (c0 & 1);
            return (sum & 15, sum >> 4);
        }

        public static int Hc138(int select, int g1, int g2aN, int g2bN) =>
            (g1 == 1 && g2aN == 0 && g2bN == 0 ? ~(1 << (select & 7)) : -1) & 255;

        public static int Hc139(int select, int gN) => (gN == 1 ? -1 : ~(1 << (select & 3))) & 15;

        public static (int AddressN, int GroupSelectN, int EnableOutN) Hc148(int inputN, int enableN)
        {
            if (enableN == 1) return (7, 1, 1);
            for (int index = 7; index >= 0; index--)
                if (Bit(inputN, index) == 0) return (~index & 7, 0, 1);
            return (7, 1, 0);
        }

        public static int Hc688(int p, int q, int oeN) => oeN == 1 || (p & 255) != (q & 255) ? 1 : 0;

        public static int Invalid(int code) => Bit(code, 2) & (Bit(code, 1) | Bit(code, 0));

        public static (int Code, int C5, int Cout, int Parity) DigitSlice(int a, int b,
            int cin = 0, int mir = 0, int inv = 0, int ce = 1, int lcin = 0)
        {
            int x0 = Bit(a, 0), x1 = Bit(a, 1), x2 = Bit(a, 2);
            int mirrorX1 = x1 ^ (mir & x0), mirrorX2 = x2 ^ (mir & Nor(x1, x0));
            int mirrorY = Bit(a, 3) ^ inv, bY = Bit(b, 3);
            int sum = Hc283((mirrorX2 << 2) | (mirrorX1 << 1) | x0, b & 7, cin | lcin).Sum;
            int c5 = Bit(sum, 3) | (Bit(sum, 2) & (Bit(sum, 1) | Bit(sum, 0)));
            int result = Hc283(sum & 7, 3 * c5, 0).Sum & 7;
            int halfCarry = c5 & ce;
            int y = mirrorY ^ bY ^ halfCarry;
            int cout = ce & ((mirrorY & bY) | (halfCarry & (mirrorY ^ bY)));
            return ((y << 3) | result, c5, cout, y ^ Bit(result, 0));
        }

        public static (int LinesN, int FrequencyN) CellOut(int q, int bad = 0)
        {
            int invalid = Invalid(q);
            int xN = Hc138(q & 7, 1, 0, 0) & 31;
            int yN = Hc139(Bit(q, 3), invalid) & 3;
            return ((yN << 5) | xN, Nor(bad, invalid));
        }

        public static int DisplayLines(int code) => CellOut(code).LinesN;
        public static int LinesOk(int linesN) => DecimalLogic.ValidLines(~linesN & 127) ? 1 : 0;

        // Getsurei display: move bit X of the low five lines to bit f[X], keep the upper two (moon, sun).
        // Not a gate; a wire permutation at the display outlet. Values outside 0..127 are rejected, not truncated.
        private static int PermuteLines(int linesN, IReadOnlyList<int> table)
        {
            if (linesN < 0 || linesN > 127) throw new ArgumentOutOfRangeException(nameof(linesN));
            int result = linesN & 0x60;
            for (int i = 0; i < 5; i++) result |= Bit(linesN, i) << table[i];
            return result;
        }

        public static int GetsureiLines(int linesN) => PermuteLines(linesN, DecimalLogic.GetsureiF);
        public static int GetsureiLinesIn(int linesN) => PermuteLines(linesN, DecimalLogic.GetsureiX);

        public static int GetsureiDisplayLines(int code)
        {
            DecimalLogic.UnpackDigit(code);
            return GetsureiLines(DisplayLines(code));
        }

        /// <summary>Display stage (card "show"): lines before the permutation, self check, blanking and lamps.</summary>
        /// <param name="lok">Line check result (1 = ok). Pass a negative value to use the card's own AOK.</param>
        public static (int RxN, int Aok, int ShN, int DerrN, int LampsN) ShowOut(int code, int valid, int lok = -1, int shxN = 0)
        {
            int ainv = Nor(Nor(Bit(code, 2), Bit(code, 2)), Nor(Bit(code, 1), Bit(code, 0)));
            int aok = Nor(ainv, ainv);
            int rxN = ((Hc139(Bit(code, 3), ainv) & 3) << 5) | (Hc138(code & 7, 1, 0, 0) & 31);
            int select = Hc139((valid & 1) | (((lok < 0 ? aok : lok) & 1) << 1), 0);
            int shN = Bit(select, 3), derrN = Bit(select, 1);
            return (rxN, aok, shN, derrN, (shN | shxN) != 0 ? 0x7F : GetsureiLines(rxN));
        }

        public static int Hc173(int q, int d, int g1N, int g2N, int clr) =>
            clr == 1 ? 0 : (g1N | g2N) == 1 ? q : d & 15;

        public static (int[] Digits, int Cout, int[] Bad) WordSlice(IReadOnlyList<int> a, IReadOnlyList<int> b,
            int mir = 0, int inv = 0, int ce = 1, int k = 0)
        {
            if (a == null) throw new ArgumentNullException(nameof(a));
            if (b == null) throw new ArgumentNullException(nameof(b));
            if (a.Count != b.Count || a.Count == 0) throw new ArgumentException("Digit counts must match and be positive");
            int lcin = k & (1 ^ ce);
            int carry = k;
            var digits = new int[a.Count];
            var bad = new int[a.Count];
            for (int i = 0; i < digits.Length; i++)
            {
                var data = DigitSlice(a[i], b[i], carry, mir, inv, ce, lcin);
                digits[i] = data.Code;
                carry = data.Cout;
                bad[i] = Invalid(b[i]);
            }
            return (digits, carry, bad);
        }

        public static (int Winh, int Clr, int Fault) CommonOut(int run, int fault, IReadOnlyList<int> frequencyN)
        {
            int ok = 1 ^ fault;
            for (int i = 0; i < Math.Min(4, frequencyN.Count); i++) ok &= frequencyN[i];
            return (1 ^ ok, 1 ^ run, fault);
        }

        public static UnitOutput UnitOut(UnitState state, UnitInput input)
        {
            if (state == null) throw new ArgumentNullException(nameof(state));
            if (input == null) throw new ArgumentNullException(nameof(input));
            int run = state.Run & input.PorN, fault = state.Fault & input.PorN;
            int[] q = run == 1 ? state.Q.ToArray() : new int[state.Q.Count];
            var result = WordSlice(q, input.B, input.Mir, input.Inv, input.Ce, input.K);
            var cells = q.Select((code, i) => CellOut(code, result.Bad[i])).ToArray();
            var common = CommonOut(run, fault, cells.Select(cell => cell.FrequencyN).ToArray());
            return new UnitOutput(q, result.Digits, result.Cout, cells.Select(cell => cell.LinesN).ToArray(),
                common.Winh, common.Clr, common.Fault);
        }

        public static UnitState UnitStep(UnitState state, UnitInput input)
        {
            UnitOutput output = UnitOut(state, input);
            int run = state.Sync1 & input.PorN, fault = output.Winh & input.PorN;
            int[] next = output.Q.Select((q, i) => run == 1
                ? Hc173(q, output.R[i], input.LoadN, output.Winh, output.Clr) : 0).ToArray();
            return new UnitState(next, input.PorN, run, fault);
        }
    }

    public static class Wire5
    {
        public const double DriverResistance = 10000;
        public const double Termination = 2000;
        public static IReadOnlyList<double> Ladder { get; } =
            Array.AsReadOnly(new[] { 1000d, 2000, 2000, 2000, 2000, 2000, 11000 });

        public static int[] Tx(int x)
        {
            if (x < 0 || x > 7) throw new ArgumentOutOfRangeException(nameof(x));
            int x2 = Gates.Bit(x, 2), x1 = Gates.Bit(x, 1), x0 = Gates.Bit(x, 0);
            return new[] { 1, x2 | x1 | x0, x2 | x1, x2 | (x1 & x0), x2, x2 & (x1 | x0) };
        }

        public static double Level(IReadOnlyList<int> drive, IReadOnlyList<double> resistances, double termination)
        {
            if (drive.Count != 6 || resistances.Count != 6)
                throw new ArgumentException("Six driver branches are required");
            CheckResistance(termination);
            double sum = 1 / termination, driven = 0;
            for (int i = 0; i < 6; i++)
            {
                CheckResistance(resistances[i]);
                DecimalLogic.CheckBit(drive[i], nameof(drive));
                double conductance = 1 / resistances[i];
                sum += conductance;
                driven += conductance * drive[i];
            }
            return driven / sum;
        }

        public static double[] Taps(IReadOnlyList<double> ladder)
        {
            if (ladder.Count != 7) throw new ArgumentException("Seven resistors are required", nameof(ladder));
            foreach (double resistance in ladder) CheckResistance(resistance);
            double total = ladder.Sum(), cumulative = 0;
            return ladder.Take(6).Select(resistance => (cumulative += resistance) / total).ToArray();
        }

        public static (int LinesN, int Bad) Rx(double value, IReadOnlyList<double> taps,
            IReadOnlyList<double> offsets = null)
        {
            if (taps.Count != 6 || (offsets != null && offsets.Count != 6))
                throw new ArgumentException("Six comparator thresholds are required");
            var compare = taps.Select((tap, i) => (value > tap + (offsets?[i] ?? 0) ? 1 : 0) ^ (i & 1)).ToArray();
            int lines = 0;
            for (int i = 0; i < 5; i++) lines |= (compare[i] ^ compare[i + 1]) << i;
            return (lines, compare[0] ^ compare[5]);
        }

        private static void CheckResistance(double value)
        {
            if (!(value > 0) || double.IsInfinity(value)) throw new ArgumentOutOfRangeException(nameof(value));
        }
    }
}
