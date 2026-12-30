# Insurance Policy API

Node.js + Express API for importing insurance policy data into MongoDB, searching policies by username, aggregating policies by user, and scheduling messages with Redis.

## 1. Requirements

- Node.js and npm
- Docker Desktop
- MongoDB and Redis (started through Docker Compose)
- PM2 (installed locally through npm)

## 2. Install dependencies

From the project root:

```powershell
npm install
```

## 3. Environment variables

Create or update `.env` in the project root:

```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://admin:insurance123@localhost:27017/insurance_db?authSource=admin&replicaSet=rs0
REDIS_URL=redis://localhost:6379
PM2_APP_NAME=insurance-api
```

Use the same credentials as your `docker-compose.yml`. Do not commit `.env` to Git.

## 4. Start MongoDB and Redis

Make sure Docker Desktop is running. From the project root:

```powershell
docker compose up -d
docker compose ps
```

Check Redis:

```powershell
docker exec -it insurance-redis redis-cli ping
```

Expected output:

```text
PONG
```

Check MongoDB logs:

```powershell
docker compose logs mongodb --tail 50
```

### MongoDB replica set (required for transactions)

The MongoDB service must start with replica-set mode enabled (`--replSet rs0`) and a valid keyfile because authentication is enabled.

After the MongoDB container is running, initialize the replica set once if it has not already been initialized:

```powershell
docker exec -it insurance-mongodb mongosh -u admin -p insurance123 --authenticationDatabase admin
```

In the Mongo shell:

```javascript
rs.initiate({
  _id: "rs0",
  members: [{ _id: 0, host: "localhost:27017" }]
})
```

If MongoDB says the replica set is already initialized, do not initialize it again. Check its state:

```javascript
rs.status()
```

The member should become `PRIMARY`. Then exit:

```javascript
exit
```

Do not run `docker compose down -v`; `-v` removes the named volumes and deletes the stored database data.

## 5. Start the API with PM2

Start the application:

```powershell
npx pm2 start server.js --name insurance-api
```

Check status and logs:

```powershell
npx pm2 status
npx pm2 logs insurance-api
```

Restart after code or environment changes:

```powershell
npx pm2 restart insurance-api --update-env
```

Other useful commands:

```powershell
npx pm2 stop insurance-api
npx pm2 delete insurance-api
```

Press `Ctrl+C` to exit the log viewer; this does not stop the PM2 application.

## 6. API endpoints

Base URL:

```text
http://localhost:5000
```

### Health check

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | Check that the API is running |

Example:

```http
GET http://localhost:5000/
```

### Upload/import policy data

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/upload` | Upload the CSV/XLSX file and start the import |

The exact upload path and multipart form field name are defined in `src/routes/uploadRoutes.js` and the upload controller. Check that route file before sending the request. If the route uses a different path or field name, use the values defined there.

Typical Postman setup (only if the route uses this configuration):
- Method: `POST`
- URL: `http://localhost:5000/api/upload`
- Body: `form-data`
- File field: check `uploadRoutes.js` / upload controller for the exact field name
- Select your CSV or XLSX file

The import service uses MongoDB transactions. Each `importBatch()` call is atomic. If the worker imports a file in multiple batches, earlier committed batches are not automatically rolled back if a later batch fails; whole-file atomicity requires one transaction spanning the complete import.

### Search policies by username

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/policies/search?username=John` | Find policies belonging to users whose first name matches the supplied username |

Example:

```http
GET http://localhost:5000/api/policies/search?username=John
```

`username` is a required query parameter. The search is case-insensitive and matches the user's `firstName`.

### Aggregate policies by user

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/policies/aggregate` | Group policies by user and return policy count and total premium |

Example:

```http
GET http://localhost:5000/api/policies/aggregate
```

### Schedule a message

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/messages/schedule` | Schedule a message for a specified date and time |

Example:

```http
POST http://localhost:5000/api/messages/schedule
Content-Type: application/json
```

Body (date and time are interpreted as India Standard Time, if that is how the controller is configured):

```json
{
  "message": "Hello, this is my scheduled message",
  "day": "2027-01-02",
  "time": "10:30"
}
```

The scheduler checks Redis for due jobs and saves processed messages in MongoDB.

## 7. CPU monitoring

The CPU monitor runs with the API process and checks Node.js process CPU usage at the configured interval. If the configured threshold is reached, it attempts to restart the PM2 application named by `PM2_APP_NAME`.

This restart mechanism requires the application to be running under PM2. A monitor running inside the same Node.js process can be delayed if that process is blocked.

## 8. Troubleshooting

### MongoDB container is restarting

```powershell
docker compose ps -a
docker compose logs mongodb --tail 100
```

Resolve the MongoDB startup error before starting the API.

### Redis connection error

```powershell
docker compose ps
docker exec -it insurance-redis redis-cli ping
```

Expected Redis response: `PONG`. Confirm `REDIS_URL=redis://localhost:6379`.

### Transaction error

If you see:

```text
Transaction numbers are only allowed on a replica set member or mongos
```

MongoDB is not running as a replica set, or the application is not connected to the replica-set URI. Confirm `rs.status()` reports a `PRIMARY` member and that `MONGO_URI` includes `replicaSet=rs0`.

### View application logs

```powershell
npx pm2 logs insurance-api --lines 100
```

## 9. Useful Docker commands

```powershell
docker compose up -d
docker compose ps
docker compose logs -f
docker compose restart
docker compose stop
docker compose down
```

`docker compose down` removes the containers and network but preserves named volumes. Avoid `docker compose down -v` unless you intentionally want to delete the persisted MongoDB and Redis data.
