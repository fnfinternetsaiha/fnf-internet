export function generatePrefixedId(prefix: string, existingIds: string[], padLength = 3): string {
  let maxNum = 0;
  for (const id of existingIds) {
    if (id.startsWith(prefix)) {
      const numericPart = parseInt(id.slice(prefix.length).replace(/\D/g, ""), 10);
      if (!Number.isNaN(numericPart) && numericPart > maxNum) {
        maxNum = numericPart;
      }
    }
  }
  return `${prefix}${(maxNum + 1).toString().padStart(padLength, "0")}`;
}

export function generateCustomerId(existingIds: string[]): string {
  return generatePrefixedId("003FNF", existingIds, 3);
}

export function generateTicketId(existingIds: string[]): string {
  let maxNum = 1000;
  for (const id of existingIds) {
    const match = id.match(/(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  }
  return `FNF-TICK-${(maxNum + 1).toString().padStart(4, "0")}`;
}

export function generateStaffId(existingIds: string[]): string {
  return generatePrefixedId("STF-", existingIds, 3);
}