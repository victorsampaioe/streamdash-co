-- Defense in depth: validate incident and recipient at queue claim; preserve unrelated notifications.
CREATE OR REPLACE FUNCTION public.claim_telegram_outbox(_limit integer DEFAULT 12)
 RETURNS SETOF telegram_outbox
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 RETURN QUERY
 WITH next_items AS MATERIALIZED (
   SELECT o.id FROM public.telegram_outbox o
   WHERE (o.status='pending' AND coalesce(o.next_attempt_at,now())<=now())
      OR (o.status='processing' AND o.updated_at<now()-interval '3 minutes')
   ORDER BY o.created_at ASC
   FOR UPDATE OF o SKIP LOCKED
   LIMIT least(greatest(_limit,1),20)
 ), decisions AS MATERIALIZED (
   SELECT o.id,
    CASE
     WHEN o.alert_event IN ('tg_server_online','tg_dns_online') AND o.incident_id IS NOT NULL THEN
       CASE WHEN EXISTS(
         SELECT 1 FROM public.incidents i
         WHERE i.id=o.incident_id AND i.server_id=o.server_id
          AND i.incident_type=CASE WHEN o.alert_event='tg_dns_online' THEN 'dns' ELSE 'server' END
          AND i.ended_at IS NOT NULL AND i.ended_at>=now()-interval '60 minutes'
          AND NOT EXISTS(SELECT 1 FROM public.incidents newer WHERE newer.server_id=i.server_id AND newer.incident_type=i.incident_type AND (newer.started_at,newer.id)>(i.started_at,i.id))
       ) AND (
         EXISTS(SELECT 1 FROM public.telegram_outbox prior WHERE prior.incident_id=o.incident_id AND prior.server_id=o.server_id AND prior.channel_id IS NOT DISTINCT FROM o.channel_id AND prior.alert_event=replace(o.alert_event,'_online','_offline') AND prior.status='sent')
         OR EXISTS(SELECT 1 FROM public.notifications_log n WHERE n.incident_id=o.incident_id AND n.server_id=o.server_id AND n.channel_id IS NOT DISTINCT FROM o.channel_id AND n.event=replace(o.alert_event,'_online','_offline') AND n.ok=true)
       ) THEN NULL ELSE 'recovery_without_matching_delivery_or_superseded' END
     WHEN o.alert_event IN ('tg_server_offline','tg_dns_offline') AND o.incident_id IS NOT NULL THEN
       CASE WHEN EXISTS(SELECT 1 FROM public.incidents i WHERE i.id=o.incident_id AND i.server_id=o.server_id AND i.ended_at IS NULL AND i.incident_type=CASE WHEN o.alert_event='tg_dns_offline' THEN 'dns' ELSE 'server' END) THEN NULL ELSE 'incident_already_resolved' END
     ELSE NULL
    END AS rejection
   FROM public.telegram_outbox o JOIN next_items n ON n.id=o.id
 ), suppressed AS (
   UPDATE public.telegram_outbox o SET status='dead',last_error=d.rejection,updated_at=now()
   FROM decisions d WHERE o.id=d.id AND d.rejection IS NOT NULL RETURNING o.id
 )
 UPDATE public.telegram_outbox o
 SET status='processing',attempts=coalesce(o.attempts,0)+1,updated_at=now()
 FROM decisions d WHERE o.id=d.id AND d.rejection IS NULL
 RETURNING o.*;
END;
$function$
;
