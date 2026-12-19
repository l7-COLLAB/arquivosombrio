select cron.schedule('arquivo_sombrio_atlas_sync_publicacoes','* * * * *','select atlas_sync.sync_published();');
