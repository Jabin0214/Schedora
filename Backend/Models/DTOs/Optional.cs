using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc.ModelBinding.Validation;

namespace InspectionApi.Models.DTOs
{
    /// <summary>
    /// A field of an update request that tells "left out" (HasValue is false: keep the saved value)
    /// from "sent as null" (HasValue is true, Value is null: clear it).
    /// </summary>
    [JsonConverter(typeof(OptionalJsonConverterFactory))]
    public readonly struct Optional<T>(T value)
    {
        public bool HasValue { get; } = true;
        // Otherwise a null sent on purpose is refused as a missing required value.
        [ValidateNever]
        public T Value { get; } = value;

        public T Or(T current) => HasValue ? Value : current;

        public static implicit operator Optional<T>(T value) => new(value);
    }

    public sealed class OptionalJsonConverterFactory : JsonConverterFactory
    {
        public override bool CanConvert(Type type) =>
            type.IsGenericType && type.GetGenericTypeDefinition() == typeof(Optional<>);

        public override JsonConverter CreateConverter(Type type, JsonSerializerOptions options) =>
            (JsonConverter)Activator.CreateInstance(
                typeof(OptionalJsonConverter<>).MakeGenericType(type.GetGenericArguments()))!;

        private sealed class OptionalJsonConverter<T> : JsonConverter<Optional<T>>
        {
            // Without this, a null for a non-nullable T would count as left out.
            public override bool HandleNull => true;

            public override Optional<T> Read(ref Utf8JsonReader reader, Type type, JsonSerializerOptions options)
            {
                if (reader.TokenType == JsonTokenType.Null && default(T) is not null)
                    throw new JsonException("This field cannot be null.");
                try
                {
                    return new(JsonSerializer.Deserialize<T>(ref reader, options)!);
                }
                catch (JsonException)
                {
                    // The inner call knows nothing of the field. Left empty, the outer one fills in its name.
                    throw new JsonException();
                }
            }

            // Left-out fields need [JsonIgnore(Condition = WhenWritingDefault)] to stay out when writing.
            public override void Write(Utf8JsonWriter writer, Optional<T> value, JsonSerializerOptions options) =>
                JsonSerializer.Serialize(writer, value.Value, options);
        }
    }
}
