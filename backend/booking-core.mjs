export const MAX_SEATS_PER_SHOWTIME = 5;

export function canAddSeats(existingCount, requestedCount, limit = MAX_SEATS_PER_SHOWTIME) {
  return Number.isInteger(existingCount) && Number.isInteger(requestedCount) &&
    existingCount >= 0 && requestedCount > 0 && existingCount + requestedCount <= limit;
}

export function countSeatsForShowtime(records, key, { excludeId = null } = {}) {
  return (records || []).reduce((total, record) => {
    if (record.id === excludeId || record.session !== key || !Array.isArray(record.seats)) return total;
    return total + record.seats.length;
  }, 0);
}
