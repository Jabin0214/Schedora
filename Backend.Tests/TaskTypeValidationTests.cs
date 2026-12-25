using System.ComponentModel.DataAnnotations;
using InspectionApi.Controllers;
using InspectionApi.Data;
using InspectionApi.Models;
using InspectionApi.Models.DTOs;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace Backend.Tests;

public class TaskTypeValidationTests
{
    [Fact]
    public void TaskTypeCreateRequiresValidNameAndColor()
    {
        var dto = new TaskTypeCreateDto
        {
            Name = string.Empty,
            Color = new string('x', 31)
        };

        var results = Validate(dto);

        Assert.Contains(results, result => result.MemberNames.Contains(nameof(TaskTypeCreateDto.Name)));
        Assert.Contains(results, result => result.MemberNames.Contains(nameof(TaskTypeCreateDto.Color)));
    }

    [Fact]
    public async Task NewTypeDoesNotTakeTheIdOfADeletedBuiltInType()
    {
        await using var context = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        context.TaskTypes.AddRange(
            new TaskType { Id = 0, Name = "Move In" },
            new TaskType { Id = 2, Name = "Routine" });
        await context.SaveChangesAsync();

        await new TaskTypesController(context, NullLogger<TaskTypesController>.Instance)
            .PostTaskType(new TaskTypeCreateDto { Name = "Pre-sale", Color = "blue" });

        Assert.Equal(4, (await context.TaskTypes.SingleAsync(t => t.Name == "Pre-sale")).Id);
    }

    [Fact]
    public async Task NewTypeGoesLastAfterAnEarlierTypeWasDeleted()
    {
        await using var context = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        context.TaskTypes.AddRange(
            new TaskType { Id = 0, Name = "Move In", DisplayOrder = 0 },
            new TaskType { Id = 4, Name = "Appliance", DisplayOrder = 4 });
        await context.SaveChangesAsync();

        await new TaskTypesController(context, NullLogger<TaskTypesController>.Instance)
            .PostTaskType(new TaskTypeCreateDto { Name = "Viewing", Color = "blue" });

        Assert.Equal(5, (await context.TaskTypes.SingleAsync(t => t.Name == "Viewing")).DisplayOrder);
    }

    [Fact]
    public void TaskTypeUpdateRejectsNegativeDisplayOrder()
    {
        var dto = new TaskTypeUpdateDto
        {
            Name = "Routine",
            Color = "green",
            DisplayOrder = -1
        };

        Assert.Contains(Validate(dto), result =>
            result.MemberNames.Contains(nameof(TaskTypeUpdateDto.DisplayOrder)));
    }

    [Fact]
    public void TaskTypeCreateRejectsWhitespaceName()
    {
        var dto = new TaskTypeCreateDto
        {
            Name = "   ",
            Color = "green"
        };

        Assert.Contains(Validate(dto), result =>
            result.MemberNames.Contains(nameof(TaskTypeCreateDto.Name)));
    }

    private static List<ValidationResult> Validate(object value)
    {
        var results = new List<ValidationResult>();
        Validator.TryValidateObject(value, new ValidationContext(value), results, validateAllProperties: true);
        return results;
    }
}
