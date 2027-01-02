using System.Text.RegularExpressions;

namespace InspectionApi.Services
{
    /// <summary>
    /// Text matching for address and tenant searches. Anything that contains the query as typed
    /// matches; so do other spellings of the same address or phone number.
    /// </summary>
    public static class ContactSearch
    {
        private const int MinPhoneDigits = 3;

        /// <summary>"12 queen st auckland" finds "12 Queen Street, Auckland Central".</summary>
        public static bool AddressMatches(string address, string query)
        {
            if (Contains(address, query)) return true;

            var queryWords = Words(query);
            if (queryWords.Length == 0) return false;

            var addressWords = Words(address);
            return queryWords.All(word => addressWords.Any(candidate => WordMatches(candidate, word)));
        }

        /// <summary>"021 123 4567" and "+64 21 123 4567" find each other.</summary>
        public static bool PhoneMatches(string phones, string query)
        {
            if (Contains(phones, query)) return true;
            if (!Regex.IsMatch(query, @"^[\d\s+()\-.]+$")) return false;

            var wanted = NormalizePhone(query);
            return wanted.Length >= MinPhoneDigits
                && Regex.Split(phones, @"[;,/\r\n]+").Any(phone => NormalizePhone(phone).Contains(wanted));
        }

        /// <summary>Every word somewhere in the names, in any order.</summary>
        public static bool NameMatches(string names, string query) =>
            query.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).All(word => Contains(names, word));

        public static bool Contains(string text, string query) =>
            text.Contains(query.Trim(), StringComparison.OrdinalIgnoreCase);

        private static string[] Words(string value) =>
            TenantContactImportService.NormalizeAddress(value).Split(' ', StringSplitOptions.RemoveEmptyEntries);

        // A word may be unfinished ("Ponson"), but street number 12 is never 120.
        private static bool WordMatches(string addressWord, string word) =>
            addressWord.StartsWith(word, StringComparison.Ordinal)
            && (addressWord.Length == word.Length
                || !char.IsAsciiDigit(word[^1])
                || !char.IsAsciiDigit(addressWord[word.Length]));

        internal static string NormalizePhone(string value)
        {
            var hasPlus = value.TrimStart().StartsWith('+');
            // "+64 (0)21" carries a trunk zero that is not dialled.
            var digits = Regex.Replace(value.Replace("(0)", ""), @"\D", "");
            if (digits.StartsWith("0064", StringComparison.Ordinal))
                return "0" + digits[4..];
            // Without a plus, 64 is only a country code when a whole number follows it.
            return digits.StartsWith("64", StringComparison.Ordinal) && (hasPlus || digits.Length >= 10)
                ? "0" + digits[2..]
                : digits;
        }
    }
}
