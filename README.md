# ELO: Ajuda T.I. + Comunicação

Dois módulos no mesmo app, com o mesmo login:

1. **Ajuda T.I.**: central de chamados.
2. **Comunicação**: chat interno com canais por setor, #geral, #avisos, #social e conversas diretas, em tempo real.

Central de chamados interna: o colaborador abre um pedido em menos de 30 segundos e acompanha tudo por aqui; a T.I. vê a fila, prioriza, atribui e responde.

## Experimente agora (sem configurar nada)

Precisa só do **Node.js 20 ou mais novo** instalado (https://nodejs.org, botão "LTS").

```bash
npm install
npm run dev
```

Abra o endereço que aparecer (normalmente http://localhost:5173). Como o arquivo `.env` não existe, o sistema entra em **modo demonstração**: os dados de exemplo ficam salvos só no seu navegador e você escolhe quem quer ser na tela de entrada:

| Pessoa | Papel |
|---|---|
| Mariana Souza | Colaboradora do Fiscal (tem chamados abertos, aguardando e resolvidos) |
| Carlos Mendes | Colaborador do Fiscal |
| Rafael Moreira | T.I. interna, administrador (vê o painel, a fila e a tela Pessoas) |
| Suporte Hardware | Terceirizado de hardware (atendente) |

O link **"Restaurar dados de exemplo"** no topo volta tudo ao início.

**Para ver o chat em tempo real no modo demonstração:** abra o app em duas abas, vá em **Comunicação** nas duas e mande uma mensagem numa delas. Ela aparece na hora na outra.

## O que já funciona (MVP)

**Colaborador**
- Entrar com a conta Microsoft 365 (ou e-mail e senha, com "Esqueci minha senha").
- Início com saudação, botão grande "Abrir novo chamado" e lista dos meus chamados com status em cores.
- Abrir chamado em 2 passos: categoria (8 cards) → descrição, anexo e urgência na mesma tela.
- Dica de autoatendimento enquanto digita ("Wi-Fi caiu? Tente isto antes").
- Colar print com Ctrl+V direto no campo de descrição.
- Linha do tempo (Aberto → Em atendimento → Aguardando você → Resolvido) e "Próximo passo" sempre visível.
- Conversa com a T.I., com anexos. Responder um chamado "Aguardando você" devolve para "Em atendimento".
- Avaliação com carinhas 😞 😐 🙂 e botão "Reabrir".

**T.I.**
- Painel com abertos, em andamento, atrasados, resolvidos hoje, tempo médio de resposta e de resolução e satisfação.
- Fila com busca e filtros (status, prioridade, categoria, setor, responsável), atribuição na própria linha e prazo em vermelho quando atrasa.
- Tela do chamado com ações rápidas (Assumir, Pedir informação, Resolver), troca de status/responsável/prioridade e **notas internas** que o colaborador não vê.
- Exportar a fila filtrada para CSV (abre no Excel).
- Tela **Pessoas** (administrador): setor, ramal, equipamento, perfil e ativo/inativo.

**Regras automáticas (no banco)**
- Protocolo legível: `#2026-0042`.
- "Estou parado" vira prioridade alta e prazo menor.
- O prazo fica pausado enquanto aguarda o solicitante.
- Sem resposta por 5 dias úteis em "Aguardando você": aviso no 4º dia e encerramento no 5º.
- Colaborador só vê os próprios chamados (regra garantida pelo banco, não só pela tela).
- E-mail a cada mudança de status, resposta ou atribuição.
- Modo escuro (ícone de lua no topo).

## Comunicação (chat), o que já funciona

- Canais #avisos (só a Diretoria publica), #geral e #social, mais um canal por setor (cada pessoa entra no seu automaticamente).
- Conversas diretas: busque um colega pelo nome e clique em "Conversar".
- Mensagens em tempo real, com nome, iniciais coloridas, horário e separadores "Hoje" e "Ontem".
- Contador de não lidas na lista, no ícone do módulo (até dentro da Central de T.I.) e no título da aba.
- Busca de pessoas e conversas, e quem está online (bolinha verde).
- Anexos de imagem e PDF (até 10 MB), inclusive colando um print com Ctrl+V ou arrastando o arquivo.
- Histórico com rolagem infinita, aviso na tela e som discreto (dá para desligar no sino, ou silenciar uma conversa só).
- Remover a própria mensagem. Moderadores e administradores removem as dos outros, com registro.
- Aviso de LGPD perto do campo de mensagem.

## Próximos passos

- **Publicar de verdade:** [docs/PUBLICAR.md](docs/PUBLICAR.md)
- **Ativar o chat:** [docs/CHAT.md](docs/CHAT.md)
- **Novidades da v4 (grupos e senha provisória):** [docs/ATUALIZACAO-V4.md](docs/ATUALIZACAO-V4.md)
- **Novidades da v5 (gestores no #avisos):** [docs/ATUALIZACAO-V5.md](docs/ATUALIZACAO-V5.md)
- **Novidades da v6 (login, perfis e visual):** [docs/ATUALIZACAO-V6.md](docs/ATUALIZACAO-V6.md)
- **Novidades da v7 (ELO):** [docs/ATUALIZACAO-V7.md](docs/ATUALIZACAO-V7.md)
- **Novidades da v8 (perfis finais e canais):** [docs/ATUALIZACAO-V8.md](docs/ATUALIZACAO-V8.md)
- **Novidades da v9 (saudação no login):** [docs/ATUALIZACAO-V9.md](docs/ATUALIZACAO-V9.md)
- **Novidades da v12 (Gerenciar para T.I., Diretoria e gestores):** [docs/ATUALIZACAO-V12.md](docs/ATUALIZACAO-V12.md)
- **Novidades da v13 (botão Excluir em Pessoas):** [docs/ATUALIZACAO-V13.md](docs/ATUALIZACAO-V13.md)
- **Novidades da v14 (anexos da T.I. visíveis ao colaborador; inativos não abrem chamado):** [docs/ATUALIZACAO-V14.md](docs/ATUALIZACAO-V14.md)
- **Novidades da v18 (sino de notificações, aviso na tela, anexos Excel e segurança):** [docs/ATUALIZACAO-V18.md](docs/ATUALIZACAO-V18.md)
- **Manutenção do dia a dia:** [docs/MANUTENCAO.md](docs/MANUTENCAO.md)
- **Melhorias sugeridas (fases 2 e 3):** [docs/MELHORIAS.md](docs/MELHORIAS.md)

## Estrutura

```
src/
  pages/            telas (Entrar, Inicio, NovoChamado, Chamado, ti/Painel, admin/Pessoas, chat/Chat)
  components/chat/  lista de conversas e janela da conversa
  components/Modulos.tsx  troca entre Ajuda T.I. e Comunicação
  lib/chat/         chat: tempo real (Supabase Realtime), versão demo, não lidas, som
  components/       peças reaproveitadas (linha do tempo, conversa, avaliação…)
  lib/api.ts        "contrato" com o back-end
  lib/api-supabase.ts  versão real (Supabase)
  lib/api-demo.ts      versão demonstração (navegador)
supabase/
  migrations/       estrutura do banco, regras de negócio e segurança
  seed.sql          setores, categorias e artigos de ajuda
  demo-data.sql     pessoas e chamados fictícios (opcional, só para teste)
  chat-demo-data.sql  conversas fictícias do chat (opcional)
  functions/notificar  envio de e-mails
```

Tecnologias: React + TypeScript + Tailwind CSS + ícones Lucide, Supabase (PostgreSQL, login e arquivos) e Resend (e-mail).
