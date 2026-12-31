# Fábrica Pro Delphus

App de tablet para calcular fórmulas e seguir o preparo passo a passo. Funciona sem internet, com os dados guardados no próprio tablet.

As fórmulas que vêm no app são exemplos inventados. **Nenhuma fórmula real deve entrar neste repositório.**

## Como está montado

- `www/`: as telas, em HTML, CSS e JavaScript, sem etapa de compilação.
- `www/armazem.js` e `android/.../RecordDatabase.java`: gravação em SQLite.
- `android/`: o app Android, feito com Capacitor.
- `testes/`: contas, gravação, proteção de números e um teste do app em emulador.

## Testar

```bash
npm ci && npm test
```

A cada envio para a `main`, o GitHub monta o app e testa num Android 13.

## Publicar uma versão

Na primeira vez, crie a chave de assinatura com `./ferramentas/criar-chave.sh` e guarde uma cópia da pasta que ele cria. Depois, cada etiqueta `v*` gera um APK assinado na página de versões:

```bash
git tag v0.1.0 && git push origin v0.1.0
```
