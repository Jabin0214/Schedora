using InspectionApi.Models.DTOs;
using InspectionApi.Services;

namespace Backend.Tests;

public class AiInspectionPromptBuilderTests
{
    [Theory]
    [InlineData("Move Out", false, "full")]
    [InlineData("搬出", true, "full")]
    [InlineData("搬出", true, "generalOnly")]
    [InlineData("Routine", true, "full")]
    [InlineData("Move In", false, "full")]
    public void OverallJudgmentUsesSeverityAcrossObservations(string inspectionType, bool audienceNotes, string outputMode)
    {
        const string findings = "室内卫生完全不达退租要求：浴室地板缝隙发霉，马桶洗手盆脏，玻璃门未清洗；厨房油渍、食物残渣，冰箱污渍较多；房间灰尘垃圾较多，窗帘污渍，各处垃圾和私人物品。";
        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(new AiInspectionPolishRequestDto
        {
            InspectionType = inspectionType,
            Notes = audienceNotes ? "" : findings,
            TenantNotes = audienceNotes ? findings : null,
            LandlordNotes = audienceNotes ? "" : null,
            OutputMode = outputMode
        });

        Assert.Contains("Derive Overall Presentation and Assessment from the combined observations", prompt);
        Assert.Contains("widespread or serious cleaning failures", prompt);
        Assert.Contains("Unmentioned individual items may still be described as in good condition", prompt);
        Assert.DoesNotContain("If the overall presentation is not mentioned, write", prompt);
        Assert.DoesNotContain("Describe the overall condition as good apart from the stated exceptions", prompt);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void MoveOutTenantSnippetRequestsCleaningRemovalAndContactWithoutAssumingAbandonment(bool audienceNotes)
    {
        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(new AiInspectionPolishRequestDto
        {
            InspectionType = "搬出",
            Notes = audienceNotes ? "" : "室内卫生不达要求，垃圾和私人物品未清走。租客可能跑路了。",
            TenantNotes = audienceNotes ? "室内卫生不达要求，垃圾和私人物品未清走。租客可能跑路了。" : null
        });

        Assert.Contains("For move-out tenant snippets, turn supported cleaning and rubbish/removal findings into clear requests", prompt);
        Assert.Contains("short numbered list", prompt);
        Assert.Contains("contact property management promptly to confirm their arrangements", prompt);
        Assert.Contains("Do not turn suspected departure or abandonment into a confirmed fact", prompt);
        Assert.Contains("Do not add a routine 2-week deadline", prompt);
    }

    [Fact]
    public void BuildsPromptWithTaskContextAndProfessionalTone()
    {
        var request = new AiInspectionPolishRequestDto
        {
            Address = "12 Queen Street, Auckland",
            InspectionType = "Routine",
            Notes = "厨房很脏，墙上有划痕",
            IsBillable = true
        };

        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(request);

        Assert.Contains("12 Queen Street, Auckland", prompt);
        Assert.Contains("Routine", prompt);
        Assert.Contains("厨房很脏，墙上有划痕", prompt);
        Assert.Contains("New Zealand property inspector", prompt);
        Assert.Contains("property manager", prompt);
        Assert.Contains("professional", prompt);
        Assert.Contains("Do not invent", prompt);
    }

    [Fact]
    public void BuildsPromptWithConfiguredReportInstructions()
    {
        var request = new AiInspectionPolishRequestDto
        {
            Address = "12 Queen Street, Auckland",
            InspectionType = "Routine",
            Notes = "rangehood filter dirty",
            IsBillable = true
        };

        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(
            request,
            "Always mention that tenant cleaning evidence should be sent by email.");

        Assert.Contains("Configured report prompt:", prompt);
        Assert.Contains("tenant cleaning evidence should be sent by email", prompt);
    }

    [Fact]
    public void BuildsPromptWithJsonOnlyOutputContractAndSeparatedEnglishChineseFields()
    {
        var request = new AiInspectionPolishRequestDto
        {
            Address = "8 Test Road",
            InspectionType = "Move Out",
            Notes = "bathroom mould, carpet stain",
            IsBillable = false
        };

        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(request);

        Assert.Contains("Return JSON only", prompt);
        Assert.Contains("English official record", prompt);
        Assert.Contains("Chinese proofreading reference", prompt);
        Assert.Contains("English is the usable final text", prompt);
        Assert.Contains("Do not mix Chinese into the English fields", prompt);
        Assert.Contains("General Notes", prompt);
        Assert.Contains("Specific Advice", prompt);
        Assert.Contains("\"englishGeneralText\"", prompt);
        Assert.Contains("\"englishTenantText\"", prompt);
        Assert.Contains("\"englishLandlordText\"", prompt);
        Assert.Contains("\"chineseReferenceText\"", prompt);
        Assert.Contains("\"summary\"", prompt);
    }

    [Fact]
    public void BuildsGeneralOnlyPromptWithSmallerOutputContract()
    {
        var request = new AiInspectionPolishRequestDto
        {
            Address = "8 Test Road",
            InspectionType = "Routine",
            Notes = "rangehood filter dirty",
            IsBillable = false,
            OutputMode = "generalOnly"
        };

        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(request);

        Assert.Contains("Return JSON only", prompt);
        Assert.Contains("\"englishGeneralText\"", prompt);
        Assert.Contains("\"summary\"", prompt);
        Assert.DoesNotContain("\"englishTenantText\"", prompt);
        Assert.DoesNotContain("\"englishLandlordText\"", prompt);
        Assert.DoesNotContain("\"chineseReferenceText\"", prompt);
    }

    [Theory]
    [InlineData("例行检查", null)]
    [InlineData("例行检查", "Clean the bathroom floor and toilet. Signs of mould.")]
    [InlineData("搬出", null)]
    [InlineData("搬出", "Clean the bathroom floor and toilet. Signs of mould.")]
    public void NonMoveInGeneralNotesAlwaysUseFivePlainTextSections(string inspectionType, string? tenantNotes)
    {
        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(new AiInspectionPolishRequestDto
        {
            InspectionType = inspectionType,
            Notes = "Bathroom floor and toilet need cleaning. Signs of mould.",
            TenantNotes = tenantNotes
        });

        Assert.Contains("English General always uses all five sections", prompt);
        Assert.Contains("Overall Presentation:\n[", prompt);
        Assert.Contains("Tenant Care:\n[", prompt);
        Assert.Contains("Maintenance:\n[", prompt);
        Assert.Contains("Risk Areas:\n[", prompt);
        Assert.Contains("Assessment:\n[", prompt);
        Assert.Contains("Keep findings and required follow-up in English General even when English Tenant repeats them", prompt);
        Assert.DoesNotContain("putting each section on its own bulleted line", prompt);
    }

    [Fact]
    public void BuildsPromptWithTenantDeadlineAndOwnerNotificationRules()
    {
        var request = new AiInspectionPolishRequestDto
        {
            Address = "5 Example Lane",
            InspectionType = "Routine",
            Notes = "rangehood filter dirty, bathroom glass has soap scum, gutter leaking",
            IsBillable = true
        };

        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(request);

        Assert.Contains("2 weeks", prompt);
        Assert.Contains("photographic evidence", prompt);
        Assert.Contains("Tenant Tasks", prompt);
        Assert.Contains("Owner Notifications", prompt);
        Assert.Contains("do not request tenant action", prompt);
    }

    [Fact]
    public void RequiresEnglishGeneralTextToUseFiveExplicitPillarLabels()
    {
        var request = new AiInspectionPolishRequestDto
        {
            Address = "7 Sample Street",
            InspectionType = "Routine",
            Notes = "kitchen dirty, garage leak mark",
            IsBillable = true
        };

        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(request);

        Assert.Contains("englishGeneralText must include these exact labels", prompt);
        Assert.Contains("Overall Presentation:", prompt);
        Assert.Contains("Tenant Care:", prompt);
        Assert.Contains("Maintenance:", prompt);
        Assert.Contains("Risk Areas:", prompt);
        Assert.Contains("Assessment:", prompt);
    }

    [Fact]
    public void MoveInPromptIncludesInitialConditionAndHealthyHomesChecks()
    {
        var request = new AiInspectionPolishRequestDto
        {
            Address = "9 Entry Road",
            InspectionType = "搬入",
            Notes = "clean, ready for tenant",
            IsBillable = true
        };

        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(request);

        Assert.Contains("commencement inspection", prompt);
        Assert.Contains("smoke alarms", prompt);
        Assert.Contains("Fixed heating", prompt);
        Assert.Contains("rangehood", prompt);
        Assert.Contains("Bathroom extractor", prompt);
        Assert.Contains("Doors, windows, and security locks", prompt);
        Assert.Contains("Drainage or visible water ingress — No issues identified.", prompt);
    }

    [Fact]
    public void MoveInPromptRequiresFixedEvidenceChecklistAndOwnerFollowUpForMinorRepairs()
    {
        var request = new AiInspectionPolishRequestDto
        {
            Address = "9 Entry Road",
            InspectionType = "Move In",
            Notes = "All good but rangehood light not working. Contractor contacted.",
            IsBillable = true
        };

        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(request);

        Assert.Contains("Move-in englishGeneralText must always include a fixed evidence checklist", prompt);
        Assert.Contains("Move-in Checks & Observations:", prompt);
        Assert.Contains("Fixed heating source", prompt);
        Assert.Contains("Kitchen rangehood and extraction system", prompt);
        Assert.Contains("Bathroom extractor fan(s)", prompt);
        Assert.Contains("Doors, windows, and security locks", prompt);
        Assert.Contains("Smoke alarms", prompt);
        Assert.Contains("Visible moisture, mould, or leaks", prompt);
        Assert.Contains("Property management coordinates follow-up for repairs identified at commencement", prompt);
        Assert.Contains("rangehood light", prompt);
        Assert.DoesNotContain("full compliance verification", prompt);
    }

    [Theory]
    [InlineData(null, null)]
    [InlineData(null, "generalOnly")]
    [InlineData("", null)]
    [InlineData("", "generalOnly")]
    public void MoveInPromptUsesTheSamePlainTextChecklistForEveryInputMode(string? tenantNotes, string? outputMode)
    {
        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(new AiInspectionPolishRequestDto
        {
            InspectionType = "搬入",
            Notes = "dryer knob loose, oven knob missing, hallway light not working",
            TenantNotes = tenantNotes,
            OutputMode = outputMode
        });

        Assert.Contains("Use plain text with no Markdown bold", prompt);
        Assert.Contains("Put section headings on their own lines without bullets", prompt);
        Assert.Contains("- Fixed heating source — In good condition.", prompt);
        Assert.Contains("- Smoke alarms — No issues identified.", prompt);
        Assert.Contains("List each additional maintenance finding on its own line", prompt);
        Assert.Contains("Treat unmentioned condition items as in good condition", prompt);
        Assert.Contains("The maintenance items identified at move-in require follow-up by property management.", prompt);
        Assert.Contains("No repair arrangements were recorded.", prompt);
        Assert.DoesNotContain("putting each section on its own bulleted line", prompt);
    }

    [Fact]
    public void MoveInPromptDoesNotContradictCombinedChecksHeading()
    {
        var request = new AiInspectionPolishRequestDto
        {
            Address = "9 Entry Road",
            InspectionType = "Move In",
            Notes = "All good",
            IsBillable = true
        };

        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(request);

        Assert.Contains("Move-in Checks & Observations:", prompt);
        Assert.DoesNotContain("- Maintenance: maintenance concerns.", prompt);
        Assert.DoesNotContain("- Risk Areas: leaks, mould, or physical damage.", prompt);
    }

    [Fact]
    public void MoveOutPromptIncludesFinalConditionAndWearAndTearBoundaries()
    {
        var request = new AiInspectionPolishRequestDto
        {
            Address = "10 Exit Road",
            InspectionType = "Move Out",
            Notes = "carpet stained, rubbish left",
            IsBillable = false
        };

        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(request);

        Assert.Contains("final condition", prompt);
        Assert.Contains("reasonable wear and tear", prompt);
        Assert.Contains("tenant-responsibility cleaning", prompt);
        Assert.Contains("abandoned items", prompt);
    }

    [Fact]
    public void RoutinePromptKeepsTenantDeadlineAndOwnerMaintenanceRules()
    {
        var request = new AiInspectionPolishRequestDto
        {
            Address = "11 Routine Road",
            InspectionType = "例行检查",
            Notes = "rangehood dirty, leak under sink",
            IsBillable = true
        };

        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(request);

        Assert.Contains("routine inspection", prompt);
        Assert.Contains("2 weeks", prompt);
        Assert.Contains("photographic evidence", prompt);
        Assert.Contains("Owner Notifications", prompt);
    }

    [Fact]
    public void RoutinePromptRequiresPoliteTenantCleaningRequests()
    {
        var request = new AiInspectionPolishRequestDto
        {
            Address = "11 Routine Road",
            InspectionType = "Routine",
            Notes = "rangehood dirty, bathroom glass has soap scum",
            IsBillable = true
        };

        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(request);

        Assert.Contains("polite, respectful", prompt);
        Assert.Contains("Please clean the affected area within the next 2 weeks and send us a photo once completed", prompt);
        Assert.Contains("avoid blame", prompt);
        Assert.Contains("Do not use accusatory wording", prompt);
    }

    [Fact]
    public void SystemPromptRestrictsTheModelToInspectionWording()
    {
        var prompt = AiInspectionPromptBuilder.SystemPrompt;

        Assert.Contains("New Zealand Property Inspector", prompt);
        Assert.Contains("agent of the landlord", prompt);
        Assert.Contains("Do not provide legal advice", prompt);
        Assert.Contains("firm but fair", prompt);
    }
    [Fact]
    public void PromptsTreatUnmentionedItemsAsGoodWithoutInventingTestsOrResponsibility()
    {
        var moveIn = AiInspectionPromptBuilder.BuildUserPrompt(new AiInspectionPolishRequestDto { InspectionType = "Move In", Notes = "clean" });
        var moveOut = AiInspectionPromptBuilder.BuildUserPrompt(new AiInspectionPolishRequestDto { InspectionType = "Move Out", Notes = "wall marks" });
        Assert.Contains("Treat unmentioned condition items as in good condition", moveIn);
        Assert.Contains("explicitly uninspected, inaccessible, uncertain, or not applicable", moveIn);
        Assert.Contains("Do not invent physical testing", moveIn);
        Assert.DoesNotContain("Not recorded in the inspection notes", moveIn);
        Assert.DoesNotContain("say that no issue was recorded in the notes", moveIn);

        Assert.Contains("Do not assign tenant responsibility", moveOut);
        Assert.Contains("compare with the commencement inspection", moveOut);
    }

    [Fact]
    public void RoutinePromptUsesWarmPlainLanguageForTenantRequests()
    {
        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(new AiInspectionPolishRequestDto { InspectionType = "Routine", Notes = "dirty filter" });
        Assert.Contains("send us a photo once completed", prompt);
        Assert.Contains("Do not include greetings, headings, sign-offs, or thanks", prompt);
    }

    [Fact]
    public void ReportPromptRequestsConsistentConciseAndCompleteProofreadingOutput()
    {
        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(new AiInspectionPolishRequestDto { InspectionType = "Move In", Notes = "clean, light broken" });
        Assert.Contains("Avoid repeating the same detail", prompt);
        Assert.Contains("Do not state that no action is required when follow-up is needed", prompt);
        Assert.Contains("translate all three English fields", prompt);
        Assert.Contains("directly usable owner-facing message", prompt);
        Assert.DoesNotContain("Assessment should state whether immediate action is required", prompt);
    }

    [Fact]
    public void PromptPreservesRecordedFollowUpActions()
    {
        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(new AiInspectionPolishRequestDto { InspectionType = "Move In", Notes = "light broken, contractor contacted" });
        Assert.Contains("Preserve recorded follow-up actions", prompt);
    }

    [Fact]
    public void OwnerMessageReportsFindingsWithoutAskingOwnerToAct()
    {
        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(new AiInspectionPolishRequestDto { InspectionType = "Routine", Notes = "leak under sink" });
        Assert.Contains("Do not ask the owner to arrange, investigate, repair, or take action", prompt);
        Assert.DoesNotContain("politely request appropriate investigation or follow-up", prompt);
    }

    [Fact]
    public void OwnerMessageAvoidsGenericAwarenessAndFollowUpFiller()
    {
        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(new AiInspectionPolishRequestDto { InspectionType = "Routine", Notes = "leak under sink" });
        Assert.Contains("A leak was observed under the sink.", prompt);
        Assert.Contains("Do not add generic awareness or follow-up phrases", prompt);
    }

    [Fact]
    public void TenantAndOwnerTextAreEmailInsertionsSeparateFromGeneralRecord()
    {
        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(new AiInspectionPolishRequestDto { InspectionType = "Routine", Notes = "dirty filter" });
        Assert.Contains("inserted beneath existing tenant and owner headings", prompt);
        Assert.Contains("Do not include greetings, headings, sign-offs, or thanks", prompt);
        Assert.Contains("general record is separate", prompt);
    }

    [Theory]
    [InlineData("Move In")]
    [InlineData("Move Out")]
    [InlineData("Routine")]
    public void AssessmentKeepsFollowUpWithPropertyManagement(string inspectionType)
    {
        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(new AiInspectionPolishRequestDto
        {
            InspectionType = inspectionType,
            Notes = "Pest control and mailbox lock replacement arranged; otherwise all good."
        });
        Assert.Contains("The property management company coordinates maintenance and follow-up", prompt);
        Assert.Contains("Do not default to asking the owner to follow up", prompt);
        Assert.Contains("Only mention an owner decision or approval when explicitly recorded", prompt);
        Assert.DoesNotContain("whether action or owner follow-up is required", prompt);
    }

    [Fact]
    public void MoveInAudienceParagraphsIncludeInitialDefectsAndRecordedArrangements()
    {
        var prompt = AiInspectionPromptBuilder.BuildUserPrompt(new AiInspectionPolishRequestDto
        {
            InspectionType = "Move In",
            Notes = "屋内有虫尸体，已经安排了害虫防治，信箱钥匙缺失，已安排更换锁；其余一切良好"
        });
        Assert.Contains("exactly one short paragraph each", prompt);
        Assert.Contains("include the reported pre-existing issues and their recorded arrangements", prompt);
        Assert.Contains("Do not reduce the tenant paragraph to only a no-action statement", prompt);
        Assert.Contains("Pest observations", prompt);
        Assert.Contains("Assess only the condition and recorded arrangements", prompt);
    }

}
