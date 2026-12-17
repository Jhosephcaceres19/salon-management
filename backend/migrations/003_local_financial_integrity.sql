BEGIN;

-- Compound keys let PostgreSQL enforce that related financial records belong
-- to the same salon and, where applicable, the same employee.
ALTER TABLE service_records
  ADD CONSTRAINT service_records_business_id_id_key UNIQUE (business_id, id),
  ADD CONSTRAINT service_records_business_employee_id_key UNIQUE (business_id, employee_id, id);
ALTER TABLE settlements
  ADD CONSTRAINT settlements_business_id_id_key UNIQUE (business_id, id),
  ADD CONSTRAINT settlements_business_employee_id_key UNIQUE (business_id, employee_id, id);
ALTER TABLE expenses
  ADD CONSTRAINT expenses_business_id_id_key UNIQUE (business_id, id);
ALTER TABLE cash_registers
  ADD CONSTRAINT cash_registers_business_id_id_key UNIQUE (business_id, id);
ALTER TABLE payments
  ADD CONSTRAINT payments_business_id_id_key UNIQUE (business_id, id);

-- Usernames are compared case-insensitively by the login API, so uniqueness
-- must use the same rule.
CREATE UNIQUE INDEX users_business_username_ci_uq
  ON users (business_id, lower(username));
CREATE UNIQUE INDEX commission_history_employee_effective_uq
  ON commission_history (business_id, employee_id, effective_from);

-- Keep the service rows already linked to a settlement, adding the tenant and
-- employee columns needed to validate both sides of that relationship.
ALTER TABLE settlement_items
  ADD COLUMN business_id uuid,
  ADD COLUMN employee_id uuid;
UPDATE settlement_items AS item
SET business_id = settlement.business_id,
    employee_id = service_record.employee_id
FROM settlements AS settlement,
     service_records AS service_record
WHERE settlement.id = item.settlement_id
  AND service_record.id = item.service_record_id;
ALTER TABLE settlement_items
  ALTER COLUMN business_id SET NOT NULL,
  ALTER COLUMN employee_id SET NOT NULL;
ALTER TABLE settlement_items
  DROP CONSTRAINT settlement_items_settlement_id_fkey,
  DROP CONSTRAINT settlement_items_service_record_id_fkey,
  ADD CONSTRAINT settlement_items_business_settlement_fk
    FOREIGN KEY (business_id, employee_id, settlement_id)
    REFERENCES settlements (business_id, employee_id, id),
  ADD CONSTRAINT settlement_items_business_service_fk
    FOREIGN KEY (business_id, employee_id, service_record_id)
    REFERENCES service_records (business_id, employee_id, id);

-- Replace single-column actor/parent references with tenant-scoped FKs.
ALTER TABLE commission_history
  DROP CONSTRAINT commission_history_changed_by_fkey,
  ADD CONSTRAINT commission_history_actor_business_fk
    FOREIGN KEY (business_id, changed_by) REFERENCES users (business_id, id);
ALTER TABLE service_records
  DROP CONSTRAINT service_records_cancelled_by_fkey,
  DROP CONSTRAINT service_records_created_by_fkey,
  ADD CONSTRAINT service_records_cancel_actor_business_fk
    FOREIGN KEY (business_id, cancelled_by) REFERENCES users (business_id, id),
  ADD CONSTRAINT service_records_create_actor_business_fk
    FOREIGN KEY (business_id, created_by) REFERENCES users (business_id, id);
ALTER TABLE settlements
  DROP CONSTRAINT settlements_created_by_fkey,
  ADD CONSTRAINT settlements_create_actor_business_fk
    FOREIGN KEY (business_id, created_by) REFERENCES users (business_id, id);
ALTER TABLE payments
  DROP CONSTRAINT payments_settlement_id_fkey,
  DROP CONSTRAINT payments_recorded_by_fkey,
  ADD CONSTRAINT payments_business_settlement_fk
    FOREIGN KEY (business_id, settlement_id) REFERENCES settlements (business_id, id),
  ADD CONSTRAINT payments_recorded_by_business_fk
    FOREIGN KEY (business_id, recorded_by) REFERENCES users (business_id, id);
ALTER TABLE expenses
  DROP CONSTRAINT expenses_recorded_by_fkey,
  ADD CONSTRAINT expenses_recorded_by_business_fk
    FOREIGN KEY (business_id, recorded_by) REFERENCES users (business_id, id);
ALTER TABLE cash_registers
  DROP CONSTRAINT cash_registers_opened_by_fkey,
  DROP CONSTRAINT cash_registers_closed_by_fkey,
  ADD CONSTRAINT cash_registers_opened_by_business_fk
    FOREIGN KEY (business_id, opened_by) REFERENCES users (business_id, id),
  ADD CONSTRAINT cash_registers_closed_by_business_fk
    FOREIGN KEY (business_id, closed_by) REFERENCES users (business_id, id);
ALTER TABLE audit_logs
  DROP CONSTRAINT audit_logs_actor_user_id_fkey,
  ADD CONSTRAINT audit_logs_actor_business_fk
    FOREIGN KEY (business_id, actor_user_id) REFERENCES users (business_id, id);

-- A worker advance is an auditable transaction that can later be applied to
-- exactly one settlement. It is no longer represented only by a summary total.
CREATE TABLE employee_advances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id),
  employee_id uuid NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  payment_method text NOT NULL CHECK (payment_method IN ('CASH', 'TRANSFER', 'OTHER')),
  reference text,
  description text NOT NULL,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'APPLIED', 'VOID')),
  settlement_id uuid,
  void_reason text,
  recorded_by uuid NOT NULL,
  paid_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, employee_id, id),
  FOREIGN KEY (business_id, employee_id) REFERENCES employees (business_id, id),
  FOREIGN KEY (business_id, employee_id, settlement_id)
    REFERENCES settlements (business_id, employee_id, id),
  FOREIGN KEY (business_id, recorded_by) REFERENCES users (business_id, id),
  CHECK (
    (status = 'OPEN' AND settlement_id IS NULL AND void_reason IS NULL)
    OR (status = 'APPLIED' AND settlement_id IS NOT NULL AND void_reason IS NULL)
    OR (status = 'VOID' AND void_reason IS NOT NULL)
  )
);

-- Tie cash-register movements to the same salon and add explicit links to
-- settlement payments and employee advances. The register tracks cash only.
ALTER TABLE cash_movements
  ADD COLUMN payment_id uuid,
  ADD COLUMN advance_id uuid,
  ADD CONSTRAINT cash_movements_business_register_fk
    FOREIGN KEY (business_id, cash_register_id)
    REFERENCES cash_registers (business_id, id),
  ADD CONSTRAINT cash_movements_business_service_fk
    FOREIGN KEY (business_id, service_record_id)
    REFERENCES service_records (business_id, id),
  ADD CONSTRAINT cash_movements_business_expense_fk
    FOREIGN KEY (business_id, expense_id)
    REFERENCES expenses (business_id, id),
  ADD CONSTRAINT cash_movements_business_creator_fk
    FOREIGN KEY (business_id, created_by) REFERENCES users (business_id, id),
  ADD CONSTRAINT cash_movements_business_payment_fk
    FOREIGN KEY (business_id, payment_id) REFERENCES payments (business_id, id),
  ADD CONSTRAINT cash_movements_business_advance_fk
    FOREIGN KEY (business_id, advance_id)
    REFERENCES employee_advances (business_id, id),
  ADD CONSTRAINT cash_movements_source_type_check CHECK (
    (service_record_id IS NULL OR movement_type = 'INCOME')
    AND (expense_id IS NULL OR movement_type = 'EXPENSE')
    AND (payment_id IS NULL OR movement_type = 'SETTLEMENT')
    AND (advance_id IS NULL OR movement_type = 'ADVANCE')
  );
CREATE UNIQUE INDEX cash_movements_payment_uq
  ON cash_movements (payment_id) WHERE payment_id IS NOT NULL;
CREATE UNIQUE INDEX cash_movements_advance_uq
  ON cash_movements (advance_id) WHERE advance_id IS NOT NULL;
CREATE UNIQUE INDEX cash_movements_service_record_uq
  ON cash_movements (service_record_id) WHERE service_record_id IS NOT NULL;
CREATE UNIQUE INDEX cash_movements_expense_uq
  ON cash_movements (expense_id) WHERE expense_id IS NOT NULL;

-- Lookup indexes used by admin and worker screens and cash close reports.
CREATE INDEX users_business_role_active_idx ON users (business_id, role, is_active);
CREATE INDEX employees_business_name_idx ON employees (business_id, full_name);
CREATE INDEX services_business_active_name_idx ON services (business_id, is_active, name);
CREATE INDEX service_records_business_status_date_idx
  ON service_records (business_id, status, performed_at DESC);
CREATE INDEX settlements_business_employee_created_idx
  ON settlements (business_id, employee_id, created_at DESC);
CREATE INDEX payments_business_settlement_paid_idx
  ON payments (business_id, settlement_id, paid_at DESC);
CREATE INDEX expenses_business_incurred_idx ON expenses (business_id, incurred_at DESC);
CREATE INDEX cash_registers_business_opened_idx
  ON cash_registers (business_id, opened_at DESC);
CREATE INDEX cash_movements_register_created_idx
  ON cash_movements (business_id, cash_register_id, created_at DESC);
CREATE INDEX employee_advances_open_idx
  ON employee_advances (business_id, employee_id, paid_at DESC)
  WHERE status = 'OPEN';

-- Keep updated_at reliable for direct SQL and future clients too.
CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER businesses_set_updated_at BEFORE UPDATE ON businesses
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER employees_set_updated_at BEFORE UPDATE ON employees
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER services_set_updated_at BEFORE UPDATE ON services
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER service_records_set_updated_at BEFORE UPDATE ON service_records
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER settlements_set_updated_at BEFORE UPDATE ON settlements
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER expenses_set_updated_at BEFORE UPDATE ON expenses
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER employee_advances_set_updated_at BEFORE UPDATE ON employee_advances
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Worker login accounts must always be attached to a worker profile.
CREATE FUNCTION ensure_employee_user_is_worker() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM users
    WHERE id = NEW.user_id
      AND business_id = NEW.business_id
      AND role = 'WORKER'
  ) THEN
    RAISE EXCEPTION 'employee user must have WORKER role in the same business'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER employees_require_worker_user
  BEFORE INSERT OR UPDATE OF business_id, user_id ON employees
  FOR EACH ROW EXECUTE FUNCTION ensure_employee_user_is_worker();
CREATE FUNCTION prevent_worker_role_removal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.role <> 'WORKER' AND EXISTS (
    SELECT 1 FROM employees WHERE user_id = NEW.id AND business_id = NEW.business_id
  ) THEN
    RAISE EXCEPTION 'an employee account must retain WORKER role'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER users_keep_employee_role
  BEFORE UPDATE OF role ON users
  FOR EACH ROW EXECUTE FUNCTION prevent_worker_role_removal();

COMMIT;
