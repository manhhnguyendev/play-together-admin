/** Seven separable hues for the session lifecycle; luminance apart, not just hue. */
export const STATUS_HUES: Record<string, string> = {
  SETTLED: '#3FB97F',
  ENDED_EARLY: '#FF7A45',
  SCHEDULED: '#22B8CF',
  LIVE: '#4096FF',
  DISPUTED: '#F4B740',
  PROPOSED: '#FF85C0',
  CLOSED: '#8C8C99',
}

export const statusHue = (status: string): string => STATUS_HUES[status] ?? '#8C8C99'