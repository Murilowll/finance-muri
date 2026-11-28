# Controle Financeiro — Estilo Notion + Firebase (`financia-muri`)

Aplicação web conectada ao **Firebase Cloud Firestore (`financia-muri`)**, pronta para rodar localmente ou subir atualizações na nuvem (Vercel / Firebase Hosting / Netlify) **sem nunca perder seus dados**.

## Como rodar localmente

```bash
npm run dev
```

Acesse: **http://localhost:5173**

## Subir na nuvem (Deploy sem perder dados)

Como todos os dados ficam salvos no **Cloud Firestore** (`financia_months` e `financia_meta`), você pode publicar o frontend estático (`npm run build` → pasta `dist`) na **Vercel**, **Firebase Hosting** ou **Netlify** e atualizar o código quantas vezes quiser sem afetar suas tabelas, parcelas ou caixinhas.

### Ativando o Cloud Firestore (caso ainda não tenha clicado no Console)

1. Acesse: https://console.firebase.google.com/project/financia-muri/firestore
2. Clique em **Criar banco de dados** → escolha a região (ex: `southamerica-east1` São Paulo) → **Modo de teste** (ou regras autenticadas).
3. *(Opcional — máxima segurança)* Ative o provedor **Google** em **Authentication → Sign-in method**, faça login pelo botão **Google** no topo do app e use esta regra no Firestore para travar o banco exclusivamente no seu e-mail:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if request.auth != null && request.auth.token.email == "SEU_EMAIL@gmail.com";
    }
  }
}
```
