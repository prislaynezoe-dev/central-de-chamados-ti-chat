# Atualização v9: saudação dinâmica no login

- `src/lib/saudacao.ts`: função pura `obterSaudacao(data, subtituloDinamico)` → `{ titulo, subtitulo }`, sempre no horário de Brasília.
- `src/components/SaudacaoLogin.tsx`: componente com texto neutro inicial, atualização a cada minuto, fade de ~300 ms (desligado com "reduzir movimento"), "Entre" em azul #1D4ED8, centralizado no celular e à esquerda no computador.
- No login (`src/pages/Entrar.tsx`), `SUBTITULO_DINAMICO = true`. Para usar o subtítulo fixo, troque para `false`.
- Intervalos que a tabela não cobria: 08:01–08:29 usa "Bom dia! Entre, a equipe já está chegando."; 12:00–13:14 usa "Boa tarde! Entre, a equipe já está por aqui."
- Sem SQL novo. Só enviar ao GitHub.

## v10 (ajustes)
- Saudação: título sempre em MAIÚSCULAS e subtítulo sempre em minúsculas.
- Saiu a frase "Use o e-mail da empresa e a senha que a T.I. passou para você".
- Lado azul do login: o texto longo virou tópicos: SUPORTE DE T.I. · AVISOS · CHAT.

## v11 (ajustes)
- Subtítulo da saudação justificado e alinhado ao título (centralizado no celular, à esquerda no computador).
- Marca d'água do login animada em loop (9 s): os dois elos chegam separados, se unem formando o elo e se separam de novo.
  Quem ativou "reduzir movimento" no sistema vê os elos parados (acessibilidade).
