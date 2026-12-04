---
'@adatechnology/game-vehicles': patch
'@adatechnology/game-vehicles-fleet': patch
---

Os bancos não entram mais na caixa de roda. O banco traseiro dos carros fica mais estreito até 2 cm antes da caixa: almofada e base estreitam, e só os lugares das pontas perdem largura (o do meio fica como estava); encostos, apoios de cabeça e lugares são desenhados e sentados a partir do que sobra, e ninguém senta além da almofada. Nos SUVs de três lugares (`hybrid_suv`, `midsize_suv`, `large_suv`), o lugar do meio passa a apertar os ombros na matriz de encaixe. O banco que perderia mais de 40% da largura (fileiras de ônibus sobre o eixo) fica num pódio sobre a caixa, que vai até onde ficam os pés. O pódio é desenhado depois do veículo inteiro, dentro da base do próprio banco (não cria objeto novo): pisa no assoalho desenhado, e os pés param antes de qualquer coisa que esteja à frente (banco, degrau, catraca, cobrador, outro pódio) ou de onde o assoalho acaba. O corpo expõe as caixas de roda em `c.wheelHousings`. `busRows` aceita `floorFront` para levar o assoalho além da primeira fileira; no `city_bus` o piso baixo vai até o painel e o banco do cobrador fica sobre ele.
