# APKs da Evy

Coloque aqui o APK gerado (ex.: `evy-debug.apk`).

- Download direto (repo): `apks/evy-debug.apk`
- O app consulta `web/app-version.json` para avisar sobre atualização.
- Para atualizar sem desinstalar: mantenha o mesmo `applicationId`/assinatura e aumente `versionCode`.

Quando publicar um APK novo:
1. Copie o arquivo para `apks/evy-debug.apk` (ou nome versionado).
2. Atualize `web/app-version.json` (`version`, `build`, `apk_url`, `notas`).
3. Faça commit e push.
