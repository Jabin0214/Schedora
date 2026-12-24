export interface Lane {
  lane: number;
  lanes: number;
}

/**
 * Places cards that would cover each other side by side.
 * `tops` are pixel positions in ascending order; every card has the same height.
 */
export function assignLanes(tops: number[], cardHeight: number): Lane[] {
  const result: Lane[] = [];
  let groupStart = 0;
  let laneTops: number[] = [];

  const closeGroup = (end: number) => {
    for (let i = groupStart; i < end; i++) result[i].lanes = laneTops.length;
    groupStart = end;
    laneTops = [];
  };

  tops.forEach((top, i) => {
    if (laneTops.length > 0 && laneTops.every(last => last + cardHeight <= top)) closeGroup(i);
    const free = laneTops.findIndex(last => last + cardHeight <= top);
    const lane = free === -1 ? laneTops.length : free;
    laneTops[lane] = top;
    result.push({ lane, lanes: 1 });
  });
  closeGroup(tops.length);
  return result;
}
