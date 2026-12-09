import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Keep the application ID stable so existing installs retain their local data.
  appId: 'com.hrdailyreport.manager',
  appName: 'Inspectors Report',
  webDir: 'dist',
  bundledWebRuntime: false,
  android: { allowMixedContent: false }
};

export default config;
