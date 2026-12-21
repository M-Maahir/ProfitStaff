import assert from "node:assert/strict";
import test from "node:test";
import {
  createDefaultFormValues,
  immigrationAllocationError,
  toApiRequest,
} from "../src/lib/types.ts";

test("H-1B excludes hidden H-4 expenses and validation while preserving premium processing", () => {
  const form = createDefaultFormValues();
  const fees = form.immigration;
  form.h1b_premium_enabled = "yes";
  fees.h1b_premium.amount = 1200;
  form.h4_children = 2;
  fees.h4.amount = 240;
  fees.h4_attorney.amount = 600;
  fees.h4_per_child.amount = 120;
  fees.additional_h4s = [{ ...fees.h4, label: "Extra filing", payers: [] }];

  const payload = () => toApiRequest(form).immigration;
  const hidden = payload();
  assert.equal(hidden.h1b_premium.amount, 1200);
  assert.equal(hidden.premium_enabled, true);
  assert.deepEqual(hidden.additional_h4s, []);
  for (const key of ["h4", "h4_attorney", "h4_children", "h4_per_child"]) {
    assert.equal(hidden[key], undefined);
  }
  assert.equal(immigrationAllocationError(form), null);

  form.h1b_h4_enabled = true;
  assert.ok(immigrationAllocationError(form));
  fees.additional_h4s[0].payers = ["employee"];
  assert.equal(immigrationAllocationError(form), null);
  assert.equal(payload().h4.amount, 240);
  assert.equal(payload().h4_attorney.amount, 600);
  assert.equal(payload().h4_children, 2);
  assert.equal(payload().h4_per_child.amount, 120);
  assert.equal(payload().additional_h4s.length, 1);

  form.h4_children = 0;
  assert.equal(payload().h4_per_child, undefined);
  assert.equal(payload().h4_attorney.amount, 600);
  form.h1b_h4_enabled = false;
  assert.deepEqual(payload(), hidden);
});

test("Transfer and EAD choices exclude hidden fees, dependent rows and allocation errors", () => {
  const form = createDefaultFormValues();
  const fees = form.immigration;
  const payload = () => toApiRequest(form).immigration;
  form.h1b_h4_enabled = true;
  form.h4_children = 1;
  fees.h4_attorney.amount = 100;
  fees.h4_per_child.amount = 50;

  form.visa_type = "H1 Transfer";
  form.h1_transfer_premium_enabled = "yes";
  fees.h1_transfer_premium.amount = 1200;
  const transferOff = payload();
  assert.equal(transferOff.h1_transfer_premium.amount, 1200);
  assert.equal(transferOff.h4_children, undefined);
  form.h1_transfer_h4_children = 2;
  fees.h1_transfer_h4_attorney.amount = 500;
  fees.h1_transfer_h4_per_child.amount = 120;
  fees.h1_transfer_ead.amount = 400;
  fees.h1_transfer_ead_attorney.amount = 300;
  fees.h1_transfer_additional_h4s = [{ ...fees.h1_transfer_h4_attorney, label: "Transfer" }];
  fees.h1_transfer_ead.payers = [];
  assert.deepEqual(payload(), transferOff);
  assert.equal(immigrationAllocationError(form), null);
  form.h1_transfer_h4_enabled = true;
  assert.ok(immigrationAllocationError(form));
  fees.h1_transfer_ead.payers = ["employer"];
  const transfer = payload();
  assert.equal(transfer.h4_children, 2);
  assert.equal(transfer.h4_per_child.amount, 120);
  assert.equal(transfer.h1_transfer_h4_attorney.amount, 500);
  assert.equal(transfer.h1_transfer_ead.amount, 400);
  assert.equal(transfer.h1_transfer_ead_attorney.amount, 300);
  assert.equal(transfer.h1_transfer_additional_h4s[0].label, "Transfer");
  assert.deepEqual(transfer.additional_h4s, []);

  form.visa_type = "H4 EAD";
  const eadOff = payload();
  assert.equal(eadOff.h4_children, undefined);
  form.h4_ead_children = 3;
  fees.h4_ead_filing.amount = 240;
  fees.h4_ead_attorney.amount = 600;
  fees.h4_ead_per_child.amount = 180;
  fees.ead.amount = 410;
  fees.ead_attorney.amount = 200;
  fees.h4_ead_additional_h4s = [{ ...fees.h4_ead_filing, label: "EAD", payers: [] }];
  assert.deepEqual(payload(), eadOff);
  assert.equal(immigrationAllocationError(form), null);
  form.h4_ead_enabled = true;
  assert.ok(immigrationAllocationError(form));
  fees.h4_ead_additional_h4s[0].payers = ["employee"];
  assert.equal(immigrationAllocationError(form), null);
  assert.equal(payload().h4_children, 3);
  assert.equal(payload().h4.amount, 240);
  assert.equal(payload().h4_per_child.amount, 180);
  assert.equal(payload().h4_attorney.amount, 600);
  assert.equal(payload().ead.amount, 410);
  assert.equal(payload().ead_attorney.amount, 200);
  assert.equal(payload().additional_h4s[0].label, "EAD");
  form.h4_ead_enabled = false;
  assert.deepEqual(payload(), eadOff);

  form.visa_type = "H1 Transfer";
  assert.deepEqual(payload(), transfer);
  form.h1_transfer_h4_enabled = false;
  assert.deepEqual(payload(), transferOff);
  form.visa_type = "H1B";
  assert.equal(payload().h4_children, 1);
  assert.equal(payload().h4_per_child.amount, 50);
  assert.equal(payload().h4_attorney.amount, 100);
  form.visa_type = "OPT";
  assert.equal(payload().h4_children, undefined);
  assert.equal(payload().h4_attorney, undefined);
});
