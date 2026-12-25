import { InspectionType } from '../types/api';

/**
 * Task types and templates are separate lists, each with its own ids: Routine is task type 2, while
 * template 2 is the move-out one. Only the names of the templates tell what they are for.
 */
const TEMPLATE_NAMES: Record<number, RegExp> = {
  [InspectionType.MoveIn]: /搬入|入住|move[\s-]*in/i,
  [InspectionType.MoveOut]: /搬出|退租|move[\s-]*out/i,
  [InspectionType.Routine]: /例行|routine/i,
};

/** The template meant for a task, or undefined when that is not certain: a wrong one is worse than none. */
export function matchTemplate<T extends { name: string }>(
  templates: T[],
  taskType: number | undefined,
  taskTypeName: string,
): T | undefined {
  const name = taskTypeName.trim().toLowerCase();
  const sameName = templates.filter(template => template.name.trim().toLowerCase() === name);
  if (sameName.length === 1) return sameName[0];

  const pattern = taskType == null ? undefined : TEMPLATE_NAMES[taskType];
  const matches = pattern ? templates.filter(template => pattern.test(template.name)) : [];
  return matches.length === 1 ? matches[0] : undefined;
}
