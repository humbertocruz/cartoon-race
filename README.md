# CarToon Racing

Jogo de corrida de resistência no navegador, com ranking. Next.js, Three.js, Prisma 7 e Bun.

- `game/engine.js`: regras. Mudou uma regra? Suba `ENGINE_VERSION`. `bun run balance` mede a dificuldade.
- `game/replay.js`: grava os comandos e refaz a corrida. `game/main.js` liga teclado, toque e telas; `render-arcade.js` desenha; `ranking.js` cuida do painel.
- `lib/` e `app/api/`: largada assinada (`/api/run`) e placares (`/api/scores`).
- `tools/cars.py`: gera `public/models/*.glb` no Blender (`pip install bpy==5.3.1`).

## Como o ranking evita placar falso

O navegador não envia a pontuação. Envia os comandos da corrida, e o servidor refaz a corrida inteira com a semente que ele mesmo assinou. Recusa corridas alteradas, repetidas ou mais longas do que o tempo que passou no relógio. Não impede um robô que jogue em tempo real.

O motor só usa contas que dão o mesmo resultado em todos os navegadores. Não use `Math.exp`, `Math.pow`, `**` ou `Math.sin` nas regras.

## Rodar

    bun install
    cp .env.example .env   # preencha DATABASE_URL e RUN_SECRET
    bunx prisma migrate dev
    bun dev

`bun test` roda os testes. O deploy (`vercel --prod`) aplica as migrações sozinho.

O Prisma está fixado na versão 7; a 8 não lê `schema.prisma`.
