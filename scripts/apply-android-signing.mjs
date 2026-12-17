import fs from 'fs';
import { execSync } from 'child_process';

const gradlePath = 'android/app/build.gradle';
const ksSrc = 'android-keystore/evy-debug.p12';
const ksDest = 'android/app/evy-debug.p12';

if (!fs.existsSync(gradlePath)) {
  console.log('Gradle não encontrado, pulando assinatura fixa.');
  process.exit(0);
}

// Generate a stable debug keystore if missing (same key every CI run).
if (!fs.existsSync(ksSrc)) {
  fs.mkdirSync('android-keystore', { recursive: true });
  try {
    execSync(`keytool -genkeypair -v -storetype PKCS12 -keystore ${ksSrc} -alias evydebug -keyalg RSA -keysize 2048 -validity 10000 -storepass evydebug123 -keypass evydebug123 -dname "CN=Evy,O=Natan,C=BR"`, {stdio:'inherit'});
    console.log('Keystore gerado.');
  } catch (e) {
    console.log('keytool indisponível, pulando assinatura fixa.');
    process.exit(0);
  }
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
  g = g.replace('buildTypes {', signing + "\n    buildTypes {");
  if (!g.match(/buildTypes\s*\{[\s\S]*?debug\s*\{[\s\S]*?signingConfig/)) {
    g = g.replace(/(buildTypes\s*\{[\s\S]*?debug\s*\{)/, "$1\n            signingConfig signingConfigs.debug");
  }
} else {
  g = g.replace(/android\s*\{/, "android {" + signing);
}

fs.writeFileSync(gradlePath, g);
console.log('Assinatura fixa aplicada (keystore estável).');
