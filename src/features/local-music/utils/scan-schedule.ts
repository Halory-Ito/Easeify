const SCAN_INTERVAL = 15 * 60 * 1000;

export function scheduleFolderScans(scan: () => void) {
  const startup = setTimeout(scan, 150);
  const interval = setInterval(scan, SCAN_INTERVAL);
  return () => {
    clearTimeout(startup);
    clearInterval(interval);
  };
}
