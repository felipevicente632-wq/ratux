# Ratux para PC

## Opção A: só baixar (GitHub gera o instalador para você)
1. Crie uma conta grátis em github.com e um repositório novo (pode ser privado).
2. Envie TODOS os arquivos desta pasta para o repositório (botão "Add file" > "Upload files"; inclua a pasta `.github`).
3. Abra a aba **Actions**, escolha **Gerar app do Ratux** e clique em **Run workflow**.
4. Espere uns 5 a 10 minutos. Na execução concluída, baixe em **Artifacts**:
   - `Ratux-windows-latest` → instalador `.exe` e versão portátil
   - `Ratux-macos-latest` → `.dmg`
   - `Ratux-ubuntu-latest` → `.AppImage` e `.deb`
5. Instale. Na primeira vez, o app pede o endereço do seu Ratux (o link do Worker). Só uma vez.

O endereço do seu Ratux já está gravado em `ratux.config.json`. Para trocar, edite esse arquivo antes de gerar o app.

## Opção B: gerar no seu computador (Windows)
1. Instale o Node.js (nodejs.org, versão LTS).
2. Abra o terminal nesta pasta e rode:
   npm install
   npm run build:win
3. O instalador fica na pasta `dist`.
Para testar sem instalar: `npm start`.

## Avisos
- O Windows pode mostrar "SmartScreen: aplicativo não reconhecido", porque o app não tem assinatura paga. Clique em "Mais informações" > "Executar assim mesmo".
- No Mac, o primeiro uso exige clique direito > Abrir.
- As notificações aparecem com o app aberto. Com o app fechado, elas não chegam (limite do Electron com push web).

## Se o app não abrir (versão 1.0.4 em diante)
- Se aparecer uma caixa de erro, ela mostra o motivo e onde o registro foi salvo (arquivo `ratux-log.txt`).
- Abra o Gerenciador de Tarefas (Ctrl+Shift+Esc) e finalize qualquer "Ratux" que ficou preso; depois abra de novo.
- Menu Ratux > "Limpar cache e recarregar" e "Modo compatível (sem aceleração de vídeo)" resolvem a maioria dos casos de tela branca.
- Envie TODOS os arquivos do projeto para o GitHub, inclusive `preload.js`, `main.js` e `package.json`.
