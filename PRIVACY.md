# Política de Privacidade — Katalogo

**Última atualização:** 20 de dezembro de 2026

O **Katalogo** é um aplicativo de catalogação pessoal de coleções desenvolvido com arquitetura **Offline-First**. Esta política descreve de forma simples como seus dados são tratados.

## 1. Armazenamento Local (Offline-First)
- Todos os dados das suas coleções, metadados de itens e fotografias são armazenados **localmente no seu dispositivo** (sistema de arquivos no Android/iOS ou IndexedDB no navegador do PC).
- O Katalogo não exige criação de conta nem envia seus dados automaticamente para servidores próprios.

## 2. Uso do Google Drive (Opcional)
- Caso você opte por conectar sua conta Google para sincronizar ou fazer backup entre celular e computador, o Katalogo solicita apenas o escopo restrito **`https://www.googleapis.com/auth/drive.file`** (além de `openid`, `email` e `profile` para exibir qual conta está conectada).
- Esse escopo permite que o aplicativo acesse **exclusivamente os arquivos e pastas criados pelo próprio Katalogo** no seu Google Drive (`Katalogo_Backup`). O app não lê, modifica nem exclui outros arquivos pessoais do seu Drive.
- Os tokens de autenticação são armazenados localmente com segurança no dispositivo (`SecureStore` no Android/iOS). Você pode desconectar sua conta a qualquer momento em **Ajustes → Google Drive → Desconectar** ou revogar o acesso nas configurações da sua Conta Google.

## 3. Análise de Fotos com IA (Opcional)
- Quando você utiliza a funcionalidade **Adicionar com Foto IA** ou **Importação em Lote**, uma versão compacta da foto selecionada é enviada para processamento pelos provedores de visão computacional configurados (por meio de proxy seguro ou chave pessoal informada por você em **Ajustes → Opções Avançadas**), exclusivamente para extrair metadados como marca, sabor e volume.
- O Katalogo não armazena suas imagens em servidores de terceiros para treinamento próprio nem comercializa dados pessoais.

## 4. Exclusão de Dados
- Você pode excluir itens, coleções e fotos diretamente no aplicativo a qualquer momento.
- Para remover a pasta de backup na nuvem, basta excluir a pasta `Katalogo_Backup` no seu Google Drive.

## 5. Contato
Para dúvidas sobre privacidade ou solicitações relacionadas a este aplicativo, entre em contato pelo e-mail: **pedro.eduardo1777@gmail.com** ou abra uma issue no repositório oficial: https://github.com/Lecrepus17/Katalogo.
