-- Only an authenticated supplier's terminal incorrect result can release a
-- previously debited wallet order. The immutable unique ledger reference
-- prevents duplicate credit even when a provider result is repeated.
CREATE TRIGGER IF NOT EXISTS activation_wallet_refund_incorrect
AFTER UPDATE OF status,supplier_state,last_error_code ON pix_orders
WHEN OLD.status='paid_pending_activation'
 AND OLD.supplier_state='accepted'
 AND NEW.status='needs_review'
 AND NEW.supplier_state='needs_review'
 AND NEW.last_error_code='provider_incorrect'
 AND NEW.external_reference='wallet-order-'||NEW.order_id
 AND NEW.asaas_payment_id IS NULL AND NEW.static_qr_id IS NULL
 AND NEW.paid_at_ms IS NOT NULL
 AND OLD.order_id=NEW.order_id AND OLD.owner_user_id=NEW.owner_user_id
 AND OLD.amount_cents=NEW.amount_cents
 AND EXISTS(SELECT 1 FROM activation_wallet_spends w
 JOIN activation_wallet_ledger d ON d.kind='activation' AND d.reference_id=w.order_id
 AND d.owner_user_id=w.owner_user_id AND d.delta_cents=-w.amount_cents
 WHERE w.order_id=NEW.order_id AND w.owner_user_id=NEW.owner_user_id
 AND w.amount_cents=NEW.amount_cents)
BEGIN
 INSERT INTO activation_wallet_ledger(id,owner_user_id,kind,reference_id,delta_cents,created_at_ms)
 SELECT 'activation_refund:'||NEW.order_id,NEW.owner_user_id,'activation_refund',NEW.order_id,NEW.amount_cents,NEW.updated_at_ms
 WHERE NOT EXISTS(SELECT 1 FROM activation_wallet_ledger WHERE kind='activation_refund' AND reference_id=NEW.order_id);
 UPDATE pix_orders SET status='refunded',last_error_code='provider_incorrect_wallet_refunded'
 WHERE order_id=NEW.order_id AND status='needs_review'
 AND EXISTS(SELECT 1 FROM activation_wallet_ledger r WHERE r.kind='activation_refund'
 AND r.reference_id=NEW.order_id AND r.owner_user_id=NEW.owner_user_id AND r.delta_cents=NEW.amount_cents);
END;
