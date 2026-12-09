# Agenda de Salas

Agenda de reservas de um centro de treinamento. A recepção consulta reservas pelo código, responsável, atividade ou sala. A agenda agrupa as reservas por dia e permite filtrar por data e sala.

## Executar

Com Docker e Docker Compose instalados, copie `.env.example` para `.env` e execute o comando abaixo.

```sh
docker compose up -d --build
```

Acesse [localhost:18090](http://localhost:18090). A variável `APP_PORT` define a porta publicada e `APP_HOST` define o endereço de escuta no host. Depois de alterá-las, execute `docker compose up -d` para aplicar.

O Compose guarda os dados fictícios em um volume. Para interromper a aplicação, use `docker compose stop`.

## Estrutura

- `public/` contém a interface.
- `server.mjs` serve a interface e a API na mesma origem.
- `dados/agenda.json` contém as salas, os horários fixos e as reservas iniciais.

A API de consulta oferece `GET /api/reservas` e `GET /api/salas`. O caminho `GET /api/health` indica a disponibilidade do serviço.
