# @adatechnology/serve-room-tool

O servidor da 4280: serve `examples/test-room/dist` (a sala e, por links, as páginas de área) como o `python3 -m http.server` servia.

```sh
pnpm serve:room                          # igual ao de antes: sem cabeçalho novo
pnpm serve:room --isolate                # + COOP same-origin, COEP require-corp, CORP same-origin: crossOriginIsolated === true
pnpm serve:room --isolate=credentialless # COEP credentialless
pnpm serve:room --port 4290 --dir examples/test-room/dist
```

Também por ambiente: `ROOM_ISOLATE`, `ROOM_PORT`, `ROOM_HOST`, `ROOM_DIR`. Com `--isolate` (`crossOriginIsolated`), a sala carrega sozinha a build `multithread` do Jolt, com SIMD e 0 threads de job (mesma física; `?joltBuild=single` força a outra);
sem a flag, ou se a build não carregar, fica a `single`, sem erro (`window.__joltInfo.fallback` diz por quê). `joltThreads`/`joltContacts`: ver `packages/game-physics-jolt/README.md`. O app de desktop
(`apps/desktop`) usa o mesmo `createRoomHandler`, sempre isolado.

## Registro da sala em disco e vigia de travada

A sala manda o registro (o NDJSON do painel, com o canal `perf`) duas vezes por segundo para `POST /__room-log`. O servidor grava cada sessão em
`~/.cache/adatechnology-game-kit/room-logs/<sessão>.ndjson` (`--log-dir` ou `ROOM_LOG_DIR` mudam a pasta; o caminho sai no console ao subir).
Quando uma página visível para de mandar o heartbeat por 2 s, o servidor escreve no mesmo arquivo `main_thread_stalled` (aos 2, 4, 8, 16... s) com o
último quadro que a página terminou e as contagens, e `main_thread_resumed` se ela voltar. Ele roda fora da página: grava mesmo com a aba congelada.

## Placas da máquina

`GET /__room-gpus` responde as GPUs da máquina (`/sys/class/drm` e o `/proc` do driver da NVIDIA). A sala compara com a GPU do seu contexto WebGL e, se desenha
na integrada com uma placa dedicada parada, escreve no registro como abrir o Chrome na placa.
