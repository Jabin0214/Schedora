using InspectionApi.Models;
using InspectionApi.Services;

namespace Backend.Tests;

public class GoogleSyncServiceTests
{
    [Theory]
    [InlineData(2, "例行检查")]
    [InlineData(4, "Pre-sale Inspection")]
    [InlineData(9, "检查")]
    public void TypeLabelUsesConfiguredNameForCustomTypes(int typeId, string expected)
    {
        var typeNames = new Dictionary<int, string> { [2] = "Routine", [4] = "Pre-sale Inspection" };

        Assert.Equal(expected, GoogleSyncService.GetTypeLabel((InspectionType)typeId, typeNames));
    }
}
