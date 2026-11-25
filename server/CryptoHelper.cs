using System;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace NumberMania
{
    public static class CryptoHelper
    {
        public static string GenerateSalt(int size = 16)
        {
            byte[] bytes = new byte[size];
            using (var rng = RandomNumberGenerator.Create())
            {
                rng.GetBytes(bytes);
            }
            return Convert.ToBase64String(bytes);
        }

        public static string GenerateToken(int byteLength = 32)
        {
            byte[] bytes = new byte[byteLength];
            using (var rng = RandomNumberGenerator.Create())
            {
                rng.GetBytes(bytes);
            }
            var sb = new StringBuilder(byteLength * 2);
            foreach (byte b in bytes)
                sb.Append(b.ToString("x2"));
            return sb.ToString();
        }

        public static string HashPassword(string password, string saltBase64)
        {
            byte[] salt = Convert.FromBase64String(saltBase64);
            byte[] pwdBytes = Encoding.UTF8.GetBytes(password ?? "");
            // PBKDF2-HMAC-SHA256 (100,000 iterations, 32-byte key)
            using (var hmac = new HMACSHA256(pwdBytes))
            {
                byte[] block = new byte[salt.Length + 4];
                Buffer.BlockCopy(salt, 0, block, 0, salt.Length);
                block[salt.Length] = 0;
                block[salt.Length + 1] = 0;
                block[salt.Length + 2] = 0;
                block[salt.Length + 3] = 1;

                byte[] u = hmac.ComputeHash(block);
                byte[] result = (byte[])u.Clone();
                for (int i = 1; i < 100000; i++)
                {
                    u = hmac.ComputeHash(u);
                    for (int j = 0; j < result.Length; j++)
                        result[j] ^= u[j];
                }
                return Convert.ToBase64String(result);
            }
        }

        public static bool VerifyPassword(string password, string saltBase64, string expectedHashBase64)
        {
            if (string.IsNullOrEmpty(saltBase64) || string.IsNullOrEmpty(expectedHashBase64))
                return false;
            string actual = HashPassword(password, saltBase64);
            return FixedTimeEquals(actual, expectedHashBase64);
        }

        private static bool FixedTimeEquals(string a, string b)
        {
            if (a == null || b == null || a.Length != b.Length)
                return false;
            int diff = 0;
            for (int i = 0; i < a.Length; i++)
                diff |= a[i] ^ b[i];
            return diff == 0;
        }

        public static string ExtractDigits(string input)
        {
            if (string.IsNullOrWhiteSpace(input)) return "";
            var sb = new StringBuilder();
            foreach (char c in input)
            {
                if (c >= '0' && c <= '9') sb.Append(c);
            }
            return sb.ToString();
        }

        public static string FormatVipNumber(string rawDigits)
        {
            string digits = ExtractDigits(rawDigits);
            if (string.IsNullOrEmpty(digits)) return "";
            if (digits.Length <= 2) return digits;

            var parts = new System.Collections.Generic.List<string>();
            int i = 0;
            while (i < digits.Length)
            {
                int remaining = digits.Length - i;
                if (remaining == 3 && digits.Length % 2 == 1)
                {
                    parts.Add(digits.Substring(i, 3));
                    break;
                }
                int take = Math.Min(2, remaining);
                parts.Add(digits.Substring(i, take));
                i += take;
            }
            return string.Join("-", parts);
        }

        public static string Slugify(string text)
        {
            if (string.IsNullOrWhiteSpace(text)) return "series";
            string s = text.Trim().ToLowerInvariant();
            s = Regex.Replace(s, @"[^a-z0-9]+", "-");
            s = s.Trim('-');
            return string.IsNullOrEmpty(s) ? "series" : s;
        }
    }
}
