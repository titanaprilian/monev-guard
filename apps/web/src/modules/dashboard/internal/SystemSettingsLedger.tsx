interface SettingRow {
  key: string;
  value: string;
}

const SYSTEM_SETTINGS: readonly SettingRow[] = [
  { key: 'environment', value: import.meta.env.MODE || 'development' },
  { key: 'version', value: '0.1.0' },
  { key: 'auth.access_ttl', value: '15m (900s)' },
  { key: 'auth.refresh_mode', value: 'httpOnly Cookie' },
];

export function SystemSettingsLedger() {
  return (
    <section className="bg-card border border-c rounded">
      <div className="px-4 py-3 border-b border-c flex items-center justify-between">
        <h2 className="font-medium text-sm text-fg">System Settings</h2>
        <span className="text-xs mono text-muted">runtime settings</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <tbody className="divide-y divide-[var(--border)]">
            {SYSTEM_SETTINGS.map((row) => (
              <tr key={row.key} className="hover-bg">
                <th
                  scope="row"
                  className="px-4 py-2.5 text-left font-normal text-xs mono text-muted"
                >
                  {row.key}
                </th>
                <td className="px-4 py-2.5 text-right font-medium text-xs mono tabular-nums text-fg">
                  {row.value}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
