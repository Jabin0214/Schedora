using InspectionApi.Services;

namespace Backend.Tests;

public class ContactSearchTests
{
    [Theory]
    [InlineData("12 Queen Street, Auckland Central", "12 queen st auckland", true)]
    [InlineData("12 Queen St, Auckland", "12 Queen Street", true)]
    [InlineData("5 Ponsonby Road", "ponson", true)]
    [InlineData("12A/95 Queen Street", "12 queen", true)]
    [InlineData("12/95 Queen Street", "12/9", true)]
    [InlineData("120 Queen Street", "queen 12", false)]
    [InlineData("12 Queen Street", "12 king street", false)]
    [InlineData("12 Queen Street", "皇后街", false)]
    public void AddressMatching(string address, string query, bool expected) =>
        Assert.Equal(expected, ContactSearch.AddressMatches(address, query));

    [Theory]
    [InlineData("0211234567", "021 123 4567", true)]
    [InlineData("0211234567", "+64 21 123", true)]
    [InlineData("0211234567", "6421 123 4567", true)]
    [InlineData("+64 (0)21 123 4567", "0211234567", true)]
    [InlineData("09 555 0000; +64 21 123 4567", "021-123-4567", true)]
    [InlineData("0211234567", "021 765", false)]
    [InlineData("0211234567", "12 Queen", false)]
    [InlineData("", "021", false)]
    public void PhoneMatching(string phones, string query, bool expected) =>
        Assert.Equal(expected, ContactSearch.PhoneMatches(phones, query));
}
