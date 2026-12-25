using InspectionApi.Data;
using Microsoft.EntityFrameworkCore;

namespace Backend.Tests;

public class DatabaseStartupSqlTests
{
    [Fact]
    public void SystemSettingsTableIncludesAiInspectionReportPrompt()
    {
        var sql = DatabaseStartupSql.SystemSettingsTableSql;

        Assert.Contains("\"SystemSettings\"", sql);
        Assert.Contains("AiInspectionReportPrompt", sql);
        Assert.Contains("ON CONFLICT", sql);
    }

    [Fact]
    public void InspectionRecordsTableAddsNotesColumn()
    {
        Assert.Contains("ADD COLUMN IF NOT EXISTS \"Notes\" text NULL", DatabaseStartupSql.InspectionRecordsTableSql);
    }

    [Fact]
    public void InspectionTasksTableAddsWaitUntilColumn()
    {
        Assert.Contains("ADD COLUMN IF NOT EXISTS \"WaitUntil\" date NULL", DatabaseStartupSql.InspectionTasksTableSql);
    }

    [Fact]
    public void IdentitySequenceSyncIncludesProperties()
    {
        Assert.Contains("\"Properties\"", DatabaseStartupSql.IdentitySequenceSyncSql);
    }

    [Fact]
    public void IdentitySequenceSyncIncludesTemplateTables()
    {
        var sql = DatabaseStartupSql.IdentitySequenceSyncSql;
        Assert.Contains("\"TemplateInspectionTypes\"", sql);
        Assert.Contains("\"GeneralTemplates\"", sql);
        Assert.DoesNotContain("\"CleanlinessAreas\"", sql);
        Assert.DoesNotContain("\"DamageItems\"", sql);
        Assert.DoesNotContain("\"AudienceTemplates\"", sql);
    }

    [Fact]
    public void IdentitySequenceSyncNeverMovesSequencesBack()
    {
        Assert.Contains("IF max_next > seq_next THEN", DatabaseStartupSql.IdentitySequenceSyncSql);
    }

    [Fact]
    public void TenantContactsStartupSqlCreatesContactTable()
    {
        Assert.Contains("\"TenantContacts\"", DatabaseStartupSql.TenantContactsTableSql);
        Assert.Contains("\"FK_TenantContacts_Properties_PropertyId\"", DatabaseStartupSql.TenantContactsTableSql);
        Assert.Contains("\"IX_TenantContacts_PropertyId\"", DatabaseStartupSql.TenantContactsTableSql);
        Assert.Contains("\"TenantContacts\"", DatabaseStartupSql.IdentitySequenceSyncSql);
    }

    [Fact]
    public void PropertiesStartupSqlAddsPropertyConditionColumn()
    {
        Assert.Contains("\"Properties\"", DatabaseStartupSql.PropertiesTableSql);
        Assert.Contains("\"PropertyCondition\" text", DatabaseStartupSql.PropertiesTableSql);
    }

    [Fact]
    public void InspectionTasksStartupSqlRemovesNotesLengthLimit()
    {
        Assert.Contains("\"InspectionTasks\"", DatabaseStartupSql.InspectionTasksTableSql);
        Assert.Contains("\"Notes\" TYPE text", DatabaseStartupSql.InspectionTasksTableSql);
    }

    [Fact]
    public void InspectionRecordsStartupSqlAddsAndBackfillsWorkUnits()
    {
        var sql = DatabaseStartupSql.InspectionRecordsTableSql;

        Assert.Contains("\"InspectionRecords\"", sql);
        Assert.Contains("information_schema.columns", sql);
        Assert.Contains("WHEN \"Type\" IN (0, 1) THEN 2", sql);
        Assert.Contains("ALTER COLUMN \"WorkUnits\" SET NOT NULL", sql);
    }

    [Fact]
    public void RowLevelSecurityCoversEveryTable()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>().UseNpgsql("Host=unused").Options;
        using var db = new AppDbContext(options);

        foreach (var entity in db.Model.GetEntityTypes())
            Assert.Contains($"'{entity.GetTableName()}'", DatabaseStartupSql.RowLevelSecuritySql);
    }
}
