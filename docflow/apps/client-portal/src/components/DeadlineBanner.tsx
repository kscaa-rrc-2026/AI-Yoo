interface DeadlineBannerProps {
  pendingCount: number;
  daysUntilDue: number;
  engagementLabel: string;
}

/** Section 5.2: "Plain-language deadline banner: '3 documents pending — due in 4 days for your GST filing.'" */
export function DeadlineBanner({ pendingCount, daysUntilDue, engagementLabel }: DeadlineBannerProps) {
  if (pendingCount === 0) return null;

  const overdue = daysUntilDue < 0;
  const dueText = overdue
    ? `${Math.abs(daysUntilDue)} day${Math.abs(daysUntilDue) === 1 ? '' : 's'} overdue`
    : daysUntilDue === 0
      ? 'due today'
      : `due in ${daysUntilDue} day${daysUntilDue === 1 ? '' : 's'}`;

  return (
    <div
      className={`rounded-xl px-4 py-3 text-sm font-medium ${
        overdue ? 'bg-red-50 text-red-800 border border-red-200' : 'bg-amber-50 text-amber-900 border border-amber-200'
      }`}
    >
      {pendingCount} document{pendingCount === 1 ? '' : 's'} pending — {dueText} for your {engagementLabel}.
    </div>
  );
}
