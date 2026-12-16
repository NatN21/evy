import fs from 'fs';

const manifestPath = 'android/app/src/main/AndroidManifest.xml';
if (!fs.existsSync(manifestPath)) {
  console.error('Manifest não encontrado:', manifestPath);
  process.exit(1);
}

let xml = fs.readFileSync(manifestPath, 'utf8');

const permissions = [
  'android.permission.INTERNET',
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.CAMERA',
  'android.permission.READ_MEDIA_IMAGES',
  'android.permission.READ_MEDIA_VIDEO',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.VIBRATE',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.SCHEDULE_EXACT_ALARM'
];

for (const p of permissions) {
  const tag = `    <uses-permission android:name="${p}" />`;
  if (!xml.includes(`android:name="${p}"`)) {
    xml = xml.replace('<application', `${tag}\n    <application`);
  }
}

const features = [
  'android.hardware.microphone',
  'android.hardware.camera'
];
for (const f of features) {
  const tag = `    <uses-feature android:name="${f}" android:required="false" />`;
  if (!xml.includes(`android:name="${f}"`)) {
    xml = xml.replace('<application', `${tag}\n    <application`);
  }
}

if (!xml.includes('android:usesCleartextTraffic')) {
  xml = xml.replace('<application', '<application android:usesCleartextTraffic="false"');
}

fs.writeFileSync(manifestPath, xml);
console.log('Permissões Android aplicadas.');
