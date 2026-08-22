export function calculateFare(
  mode: string,
  route?: string | null,
  entryTime?: Date,
  exitTime?: Date
): number {
  const durationMinutes = entryTime && exitTime
    ? Math.max(1, Math.ceil((exitTime.getTime() - entryTime.getTime()) / (1000 * 60)))
    : 30;

  switch (mode.toLowerCase()) {
    case 'metro':
      return Math.min(80, Math.max(20, Math.ceil(durationMinutes / 10) * 10));
    case 'bus':
      return 25.0;
    case 'rail':
    case 'train':
      return Math.min(500, Math.max(50, Math.ceil(durationMinutes / 60) * 35));
    case 'toll':
      return 120.0;
    case 'parking':
      return Math.max(30, Math.ceil(durationMinutes / 60) * 30);
    case 'monument':
      return 50.0;
    default:
      return 40.0;
  }
}
