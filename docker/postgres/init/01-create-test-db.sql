-- Cria o banco separado de testes de integração em volumes novos.
-- Em volumes já existentes o entrypoint do PostgreSQL não executa este script;
-- use: docker compose exec -T db createdb -U app orcamento_familiar_test
SELECT 'CREATE DATABASE orcamento_familiar_test OWNER app'
WHERE NOT EXISTS (
  SELECT FROM pg_database WHERE datname = 'orcamento_familiar_test'
)\gexec
