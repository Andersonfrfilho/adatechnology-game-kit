---
'@adatechnology/game-test-room': minor
---

Canal `perf` no Registro de Comportamento: resumo por segundo (fps, média, p95, máx e contagens), cada quadro lento com o tempo de cada sistema e de cada fase,
tarefas longas e quadros longos com os scripts, erros da página, promessas rejeitadas e contexto WebGL perdido. O registro é guardado no navegador e no servidor de
dev (`POST /__room-log`, tools/serve-room), que vigia o heartbeat e anota quando a página trava; a sessão que travou é oferecida para baixar ao recarregar.
