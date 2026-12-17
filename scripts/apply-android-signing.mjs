import fs from 'fs';
import path from 'path';

const gradlePath = 'android/app/build.gradle';
const ksSrc = 'android-keystore/evy-debug.p12';
const ksDest = 'android/app/evy-debug.p12';

if (!fs.existsSync(gradlePath) || !fs.existsSync(ksSrc)) {
  console.log('Gradle ou keystore não encontrado, pulando assinatura fixa.');
  process.exit(0);
}

fs.copyFileSync(ksSrc, ksDest);

let g = fs.readFileSync(gradlePath, 'utf8');
if (g.includes('evy-debug.p12')) {
  console.log('Assinatura já configurada.');
  process.exit(0);
}

const signing = `
    signingConfigs {
        debug {
            storeFile file('evy-debug.p12')
            storePassword 'evydebug123'
            keyAlias 'evydebug'
            keyPassword 'evydebug123'
        }
        release {
            storeFile file('evy-debug.p12')
            storePassword 'evydebug123'
            keyAlias 'evydebug'
            keyPassword 'evydebug123'
        }
    }`;

if (g.includes('buildTypes {')) {
  // insert signingConfigs before buildTypes
  g = g.replace('buildTypes {', signing + "\n    buildTypes {");
  // make sure buildTypes.debug uses signingConfig
  if (!g.match(/buildTypes\s*\{[\s\S]*?debug\s*\{[\s\S]*?signingConfig/)) {
    g = g.replace(/(buildTypes\s*\{[\s\S]*?debug\s*\{)/, "$1\n            signingConfig signingConfigs.debug");
  }
} else {
  // fallback: inject inside android { }
  g = g.replace(/android\s*\{/, "android {" + signing);
}

fs.writeFileSync(gradlePath, g);
console.log('Assinatura fixa aplicada (keystore estável).');
