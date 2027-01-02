using InspectionApi.Models.DTOs;

namespace InspectionApi.Services
{
    public interface IInspectionTaskService
    {
        Task<IEnumerable<InspectionTaskDto>> GetAllTasksAsync(CancellationToken cancellationToken = default, bool includeInactive = false);
        /// <summary>Visits of managed properties planned up to the end of today in New Zealand, the earliest first.</summary>
        Task<IEnumerable<InspectionTaskDto>> GetUntilTodayAsync(CancellationToken cancellationToken = default);
        Task<InspectionTaskDto> CreateTaskAsync(InspectionTaskCreateDto dto);
        Task<bool> UpdateTaskAsync(int id, InspectionTaskUpdateDto dto);
        Task<bool> DeleteTaskAsync(int id);
        Task CompleteTaskAsync(int id, TaskCompletionDto dto);
    }
}
