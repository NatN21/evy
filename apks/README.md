# APKs da Evy

Coloque aqui o APK gerado (ex.: `evy-debug.apk`).

- Download direto (raw, repo público): `https://raw.githubusercontent.com/NatN21/evy/main/apks/evy-debug.apk`
- O app consulta `web/app-version.json` para avisar sobre atualização.

Quando publicar um APK novo:
1. Copie o arquivo para `apks/evy-debug.apk`.
2. Atualize `web/app-version.json` (`version`, `build`, `notas`; `apk_url` já aponta para o raw).
3. Faça commit e push.

Para atualizar sem desinstalar: mantenha o mesmo `applicationId`/assinatura e aumente `versionCode`.
