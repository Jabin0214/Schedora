using Microsoft.EntityFrameworkCore;
using InspectionApi.Models;

namespace InspectionApi.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

        public DbSet<Property> Properties { get; set; }
        public DbSet<InspectionTask> InspectionTasks { get; set; }
        public DbSet<InspectionRecord> InspectionRecords { get; set; }
        public DbSet<TenantContact> TenantContacts { get; set; }
        public DbSet<TaskType> TaskTypes { get; set; }
        public DbSet<TemplateInspectionType> TemplateInspectionTypes { get; set; }
        public DbSet<GeneralTemplate> GeneralTemplates { get; set; }
        public DbSet<SystemSetting> SystemSettings { get; set; }
        public DbSet<Building> Buildings { get; set; }
        public DbSet<PropertyDetails> PropertyDetails { get; set; }
        public DbSet<Tenancy> Tenancies { get; set; }
        public DbSet<Record> Records { get; set; }
        public DbSet<Document> Documents { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            modelBuilder.Entity<Property>(entity =>
            {
                entity.HasKey(p => p.Id);
                entity.Property(p => p.Address).IsRequired().HasMaxLength(200);
                entity.Property(p => p.PropertyCondition);
                entity.Property(p => p.OwnerName).HasMaxLength(300);
                entity.HasIndex(p => p.Address);
            });

            modelBuilder.Entity<TenantContact>(entity =>
            {
                entity.HasKey(c => c.Id);
                entity.HasOne(c => c.Property)
                    .WithMany(p => p.TenantContacts)
                    .HasForeignKey(c => c.PropertyId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.Property(c => c.SourceAddress).IsRequired().HasMaxLength(200);
                entity.Property(c => c.Phone).HasMaxLength(80);
                entity.Property(c => c.Email).HasMaxLength(500);
                entity.Property(c => c.LeaseDateEnded).HasMaxLength(50);
                entity.HasOne<Tenancy>()
                    .WithMany()
                    .HasForeignKey(c => c.TenancyId)
                    .OnDelete(DeleteBehavior.SetNull);
                entity.HasIndex(c => c.PropertyId);
                entity.HasIndex(c => c.SourceAddress);
            });

            modelBuilder.Entity<InspectionTask>(entity =>
            {
                entity.HasKey(t => t.Id);
                entity.HasOne(t => t.Property)
                    .WithMany()
                    .HasForeignKey(t => t.PropertyId)
                    .OnDelete(DeleteBehavior.Restrict);
                entity.HasIndex(t => t.PropertyId);
                entity.HasIndex(t => t.ScheduledAt);
            });

            modelBuilder.Entity<TaskType>(entity =>
            {
                entity.HasKey(t => t.Id);
                entity.Property(t => t.Id).ValueGeneratedNever();
                entity.Property(t => t.Name).IsRequired().HasMaxLength(50);
                entity.Property(t => t.Color).HasMaxLength(30);
                entity.HasIndex(t => t.DisplayOrder);
            });

            modelBuilder.Entity<InspectionRecord>(entity =>
            {
                entity.HasKey(r => r.Id);
                entity.HasOne(r => r.Property)
                    .WithMany()
                    .HasForeignKey(r => r.PropertyId)
                    .OnDelete(DeleteBehavior.Restrict);
                entity.HasIndex(r => r.PropertyId);
                entity.HasIndex(r => r.ExecutionDate);
                entity.Property(r => r.WorkUnits).HasDefaultValue(1);
            });

            modelBuilder.Entity<TemplateInspectionType>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Name).IsRequired().HasMaxLength(50);
                entity.HasIndex(e => e.DisplayOrder);
            });

            modelBuilder.Entity<GeneralTemplate>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.HasOne(e => e.InspectionType)
                    .WithMany()
                    .HasForeignKey(e => e.InspectionTypeId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasIndex(e => e.InspectionTypeId).IsUnique();
                entity.Property(e => e.Text).HasMaxLength(2000);
            });

            modelBuilder.Entity<SystemSetting>(entity =>
            {
                entity.HasKey(e => e.Key);
                entity.Property(e => e.Key).HasMaxLength(100);
                entity.Property(e => e.Value).HasColumnType("text");
            });

            // Column lengths of the property hub tables come from the attributes on the entities.
            modelBuilder.Entity<Building>(entity =>
            {
                entity.HasIndex(b => b.StreetAddressKey).IsUnique();
                entity.Property(b => b.UpdatedAt).IsConcurrencyToken();
            });

            modelBuilder.Entity<PropertyDetails>(entity =>
            {
                entity.HasKey(d => d.PropertyId);
                entity.Property(d => d.PropertyId).ValueGeneratedNever();
                entity.Property(d => d.UpdatedAt).IsConcurrencyToken();
                entity.HasOne(d => d.Property)
                    .WithOne()
                    .HasForeignKey<PropertyDetails>(d => d.PropertyId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasOne(d => d.Building)
                    .WithMany(b => b.Units)
                    .HasForeignKey(d => d.BuildingId)
                    .OnDelete(DeleteBehavior.SetNull);
                entity.HasIndex(d => d.BuildingId);
            });

            modelBuilder.Entity<Tenancy>(entity =>
            {
                entity.HasOne(t => t.Property)
                    .WithMany()
                    .HasForeignKey(t => t.PropertyId)
                    .OnDelete(DeleteBehavior.Restrict);
                entity.Property(t => t.UpdatedAt).IsConcurrencyToken();
                entity.Property(t => t.WeeklyRent).HasPrecision(10, 2);
                entity.Property(t => t.Bond).HasPrecision(10, 2);
                entity.Property(t => t.RentInAdvance).HasPrecision(10, 2);
                entity.HasIndex(t => t.PropertyId);
                entity.HasIndex(t => t.EndDate);
            });

            modelBuilder.Entity<Record>(entity =>
            {
                // Without what it belongs to, a record would count as one for the whole company.
                entity.HasOne(r => r.Building).WithMany().HasForeignKey(r => r.BuildingId).OnDelete(DeleteBehavior.Restrict);
                entity.HasOne(r => r.Property).WithMany().HasForeignKey(r => r.PropertyId).OnDelete(DeleteBehavior.Restrict);
                entity.HasOne(r => r.Tenancy).WithMany().HasForeignKey(r => r.TenancyId).OnDelete(DeleteBehavior.Restrict);
                entity.Property(r => r.UpdatedAt).IsConcurrencyToken();
                entity.Property(r => r.Category).HasConversion<string>().HasMaxLength(50);
                entity.HasIndex(r => r.SourceKey).IsUnique();
                entity.HasIndex(r => r.BuildingId);
                entity.HasIndex(r => r.PropertyId);
                entity.HasIndex(r => r.TenancyId);
            });

            modelBuilder.Entity<Document>(entity =>
            {
                entity.HasOne(d => d.Building).WithMany().HasForeignKey(d => d.BuildingId).OnDelete(DeleteBehavior.Restrict);
                entity.HasOne(d => d.Property).WithMany().HasForeignKey(d => d.PropertyId).OnDelete(DeleteBehavior.Restrict);
                entity.HasOne(d => d.Tenancy).WithMany().HasForeignKey(d => d.TenancyId).OnDelete(DeleteBehavior.Restrict);
                entity.Property(d => d.UpdatedAt).IsConcurrencyToken();
                entity.Property(d => d.Kind).HasConversion<string>().HasMaxLength(50);
                entity.HasIndex(d => d.FilePath).IsUnique();
                entity.HasIndex(d => d.BuildingId);
                entity.HasIndex(d => d.PropertyId);
                entity.HasIndex(d => d.TenancyId);
            });
        }
    }
}
