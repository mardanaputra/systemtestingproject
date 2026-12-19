import { afterEach, describe, expect, it, vi } from "vitest";
import { Cart, CartLine } from "../src/cart.js";
import {
  AgeRestrictedError,
  CouponError,
  InsufficientStockError,
  InvalidBarcodeError,
  InvalidQuantityError,
  InventoryError,
  KioskError,
  PaymentError,
  UnknownProductError,
} from "../src/errors.js";
import { StockLedger } from "../src/inventory.js";
import {
  CARD_DECLINE_THRESHOLD_CENTS,
  changeBreakdown,
  payCard,
  payCash,
  payment,
  splitPay,
  toCents,
} from "../src/payment.js";
import {
  applyCoupon,
  bogoDiscount,
  calculateTotals,
  computeTax,
  pointsEarned,
  redeem,
  roundDiv,
} from "../src/pricing.js";
import {
  CATALOG,
  Product,
  ean13CheckDigit,
  getProduct,
  isValidBarcode,
  parseBarcode,
} from "../src/products.js";
import {
  formatMoney,
  paginate,
  renderReceipt,
  transactionId,
} from "../src/receipt.js";
import {
  FlakyCardTerminal,
  runCardCheckout,
  runCardRefund,
} from "../src/terminal.js";
import {
  CHIPS,
  CIDER,
  COFFEE,
  MILK,
  NOTEBOOK,
  SANDWICH,
  SHOT,
  TODAY,
  makeLedger,
  makeStockedCart,
} from "./fixtures.js";

const noSleep = async () => {};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ============================================================================
// 1. src/errors.js
// ============================================================================
describe("errors.js — Hierarki Custom Error", () => {
  it.each([
    ["UnknownProductError", UnknownProductError],
    ["InvalidBarcodeError", InvalidBarcodeError],
    ["InvalidQuantityError", InvalidQuantityError],
    ["AgeRestrictedError", AgeRestrictedError],
    ["CouponError", CouponError],
    ["PaymentError", PaymentError],
    ["InsufficientStockError", InsufficientStockError],
    ["InventoryError", InventoryError],
  ])("%s adalah turunan dari KioskError dan Error", (_label, ErrClass) => {
    const err = new ErrClass("pesan uji");
    expect(err).toBeInstanceOf(ErrClass);
    expect(err).toBeInstanceOf(KioskError);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe("pesan uji");
  });
});

// ============================================================================
// 2. src/products.js
// ============================================================================
describe("products.js — Katalog, Product, dan Validasi Barcode", () => {
  it("getProduct mengembalikan data lengkap produk beserta nilai default", () => {
    const coffee = getProduct(COFFEE);
    expect(coffee).toBeInstanceOf(Product);
    expect(coffee).toMatchObject({
      sku: COFFEE,
      name: "House Coffee 12oz",
      priceCents: 350,
      category: "general",
      taxExempt: false,
      ageRestricted: false,
      maxPerTxn: null,
    });

    const milk = getProduct(MILK);
    expect(milk.taxExempt).toBe(true);

    const cider = getProduct(CIDER);
    expect(cider.ageRestricted).toBe(true);

    const shot = getProduct(SHOT);
    expect(shot.maxPerTxn).toBe(4);
  });

  it("objek Product bersifat immutable (Object.freeze)", () => {
    const coffee = getProduct(COFFEE);
    expect(Object.isFrozen(coffee)).toBe(true);
    expect(() => {
      coffee.priceCents = 1;
    }).toThrow(TypeError);
  });

  it("getProduct melempar UnknownProductError untuk SKU yang tidak terdaftar", () => {
    expect(() => getProduct("9999999999999")).toThrow(UnknownProductError);
    expect(() => getProduct("")).toThrow(UnknownProductError);
    expect(() => getProduct(null)).toThrow(UnknownProductError);
  });

  it("parseBarcode mengembalikan kode valid dan menolak barcode tidak valid", () => {
    expect(parseBarcode(COFFEE)).toBe(COFFEE);
    expect(() => parseBarcode("5901234123450")).toThrow(InvalidBarcodeError);
    expect(() => parseBarcode("123")).toThrow(InvalidBarcodeError);
    expect(() => parseBarcode(5901234123457)).toThrow(InvalidBarcodeError);
  });

  it("korupsi 1 digit pada setiap barcode katalog selalu ditolak isValidBarcode", () => {
    for (const sku of CATALOG.keys()) {
      for (let i = 0; i < sku.length; i++) {
        const flippedDigit = String((Number(sku[i]) + 1) % 10);
        const corrupted = sku.slice(0, i) + flippedDigit + sku.slice(i + 1);
        expect(isValidBarcode(corrupted)).toBe(false);
      }
    }
  });

  it.each([
    ["terlalu pendek", "59012341234"],
    ["terlalu panjang", "5901234123456"],
    ["mengandung huruf", "59012341234a"],
    ["bukan string (number)", 590123412345],
    ["null", null],
  ])("ean13CheckDigit menolak prefix %s", (_label, badPrefix) => {
    expect(() => ean13CheckDigit(badPrefix)).toThrow(InvalidBarcodeError);
  });
});

// ============================================================================
// 3. src/inventory.js
// ============================================================================
describe("inventory.js — StockLedger (Stok, Set, Restock, Release, Low Stock)", () => {
  it("ledger baru tanpa argumen memiliki stok 0 untuk SKU apa pun", () => {
    const emptyLedger = new StockLedger();
    expect(emptyLedger.stockOf(COFFEE)).toBe(0);
    expect(emptyLedger.stockOf("SKU-TIDAK-ADA")).toBe(0);
  });

  it("constructor menolak initial stock bernilai 0 atau negatif dengan InventoryError", () => {
    expect(() => new StockLedger({ [COFFEE]: 0 })).toThrow(InventoryError);
    expect(() => new StockLedger({ [COFFEE]: -5 })).toThrow(InventoryError);
    expect(() => new StockLedger({ [COFFEE]: 1.5 })).toThrow(InventoryError);
  });

  it("setStock mengizinkan 0 dan menolak input non-integer atau negatif", () => {
    const ledger = makeLedger();
    ledger.setStock(COFFEE, 0);
    expect(ledger.stockOf(COFFEE)).toBe(0);

    for (const bad of [-1, 1.5, "10", NaN, Infinity, null, true]) {
      expect(() => ledger.setStock(COFFEE, bad)).toThrow(InventoryError);
    }
  });

  it("release pada SKU yang belum ada menambah stok dari 0, dan menolak qty invalid", () => {
    const ledger = new StockLedger();
    ledger.release(NOTEBOOK, 3);
    expect(ledger.stockOf(NOTEBOOK)).toBe(3);

    for (const bad of [0, -2, 1.5, "2", NaN, true]) {
      expect(() => ledger.release(NOTEBOOK, bad)).toThrow(InventoryError);
      expect(() => ledger.restock(NOTEBOOK, bad)).toThrow(InventoryError);
    }
  });

  it("reserve menolak permintaan melebihi stok dan tidak mengubah saldo stok", () => {
    const ledger = makeLedger();
    const before = ledger.stockOf(SANDWICH);
    expect(() => ledger.reserve(SANDWICH, before + 1)).toThrow(
      InsufficientStockError,
    );
    expect(ledger.stockOf(SANDWICH)).toBe(before);
  });

  it.each([
    [4, 5, true],
    [5, 5, false],
    [6, 5, false],
  ])("isLow batas threshold: stok=%i threshold=%i -> %s", (stock, threshold, expected) => {
    const ledger = new StockLedger();
    ledger.setStock(COFFEE, stock);
    expect(ledger.isLow(COFFEE, threshold)).toBe(expected);
  });
});

// ============================================================================
// 4. src/cart.js
// ============================================================================
describe("cart.js — Keranjang, Batas Transaksi, dan Verifikasi Umur", () => {
  it("add mengembalikan objek CartLine yang frozen dengan lineTotalCents akurat", () => {
    const cart = new Cart();
    const line = cart.add(COFFEE, 3);
    expect(line).toBeInstanceOf(CartLine);
    expect(Object.isFrozen(line)).toBe(true);
    expect(line.qty).toBe(3);
    expect(line.lineTotalCents).toBe(1050);
  });

  it("remove SKU yang tidak ada bersifat no-op, dan remove item terakhir mengosongkan cart", () => {
    const cart = makeStockedCart();
    const countBefore = cart.itemCount;
    cart.remove(NOTEBOOK);
    expect(cart.itemCount).toBe(countBefore);

    cart.remove(COFFEE);
    cart.remove(SANDWICH);
    cart.remove(CHIPS);
    expect(cart.isEmpty).toBe(true);
    expect(cart.itemCount).toBe(0);
    expect(cart.subtotalCents).toBe(0);
  });

  it("batas maxPerTxn berlaku baik untuk penambahan bertahap maupun sekaligus", () => {
    const cart = new Cart();
    cart.add(SHOT, 2);
    cart.add(SHOT, 2);
    expect(cart.itemCount).toBe(4);
    expect(() => cart.add(SHOT, 1)).toThrow(InvalidQuantityError);

    const cart2 = new Cart();
    expect(() => cart2.add(SHOT, 5)).toThrow(InvalidQuantityError);
  });

  it("verifyAge menolak SKU tidak dikenal dengan UnknownProductError", () => {
    const cart = new Cart();
    expect(() => cart.verifyAge("0000000000000")).toThrow(UnknownProductError);
  });

  it("clear mengosongkan lines tetapi tetap mempertahankan status ageVerified pada sesi Cart", () => {
    const cart = new Cart();
    cart.verifyAge(CIDER);
    cart.add(CIDER, 1);
    cart.clear();
    expect(cart.isEmpty).toBe(true);
    // Menambah kembali CIDER tidak melempar AgeRestrictedError karena _ageVerified tidak di-reset
    expect(() => cart.add(CIDER, 1)).not.toThrow();
    expect(cart.itemCount).toBe(1);
  });
});

// ============================================================================
// 5. src/pricing.js
// ============================================================================
describe("pricing.js — Pajak, Kupon, BOGO, Loyalty, dan Pembulatan", () => {
  it("computeTax menghitung pajak hanya pada item non-taxExempt", () => {
    const cart = new Cart();
    cart.add(COFFEE, 2); // 700 (kena pajak)
    cart.add(MILK, 2); // 850 (taxExempt)
    // 700 * 825 / 10000 = 57.75 -> 58
    expect(computeTax(cart)).toBe(58);
    expect(computeTax(cart, 0)).toBe(0);
    expect(computeTax(cart, 1000)).toBe(70);
  });

  it("calculateTotals dengan stacked coupons dan pembatasan diskon maksimal subtotal", () => {
    const cart = new Cart();
    cart.add(COFFEE, 2); // 700

    // WELCOME10 (70) + HALFOFF (350) = 420
    const stacked = calculateTotals(cart, {
      coupons: ["WELCOME10", "HALFOFF"],
      today: TODAY,
    });
    expect(stacked.discount).toBe(420);
    expect(stacked.taxable).toBe(280);
    expect(stacked.tax).toBe(23);
    expect(stacked.total).toBe(303);

    // 3x HALFOFF = 1050, tetapi dibatasi maksimal subtotal (700)
    const capped = calculateTotals(cart, {
      coupons: ["HALFOFF", "HALFOFF", "HALFOFF"],
      today: TODAY,
    });
    expect(capped.discount).toBe(700);
    expect(capped.taxable).toBe(0);
    expect(capped.tax).toBe(0);
    expect(capped.total).toBe(0);
  });

  it("calculateTotals dengan loyaltyPoints mengurangi total dan dibatasi subtotal", () => {
    const cart = new Cart();
    cart.add(NOTEBOOK, 2); // 1000

    const partial = calculateTotals(cart, { loyaltyPoints: 250, today: TODAY });
    expect(partial.discount).toBe(250);
    expect(partial.taxable).toBe(750);
    expect(partial.tax).toBe(62);
    expect(partial.total).toBe(812);

    const over = calculateTotals(cart, { loyaltyPoints: 5000, today: TODAY });
    expect(over.discount).toBe(1000);
    expect(over.tax).toBe(0);
    expect(over.total).toBe(0);
  });

  it("applyCoupon menolak kupon kadaluarsa EXPIRED1 dan batas min-spend 2499 pada SAVE5", () => {
    const cart = new Cart();
    cart.add(NOTEBOOK, 4); // 2000
    cart.add(CHIPS, 2); // 398 -> total 2398
    expect(() => applyCoupon(cart, "EXPIRED1", TODAY)).toThrow(CouponError);
    expect(() => applyCoupon(cart, "SAVE5", TODAY)).toThrow(CouponError);

    // Kupon fixed SUMMER (300) pada subtotal 199 dibatasi menjadi 199
    const smallCart = new Cart();
    smallCart.add(CHIPS, 1);
    expect(applyCoupon(smallCart, "SUMMER", TODAY)).toBe(199);
  });

  it("bogoDiscount mendukung rasio custom (buy=1, get=1) dan get=0", () => {
    expect(bogoDiscount(500, 4, 1, 1)).toBe(1000);
    expect(bogoDiscount(500, 5, 2, 0)).toBe(0);
  });

  it("roundDiv menolak pembagi nol dan input non-integer, serta menangani pembagi negatif", () => {
    expect(() => roundDiv(10, 0)).toThrow(TypeError);
    expect(() => roundDiv(1.5, 2)).toThrow(TypeError);
    expect(() => roundDiv(10, "2")).toThrow(TypeError);
    expect(roundDiv(0, 7)).toBe(0);
    expect(roundDiv(5, -2)).toBe(-3);
  });

  it("pointsEarned dan redeem menolak input non-integer dan negatif", () => {
    for (const bad of [-1, 1.5, "10", NaN]) {
      expect(() => pointsEarned(bad)).toThrow(RangeError);
      expect(() => redeem(bad)).toThrow(RangeError);
    }
  });
});

// ============================================================================
// 6. src/payment.js
// ============================================================================
describe("payment.js — Konversi Sen, Tunai, Kartu, dan Split Payment", () => {
  it("payment() membuat objek frozen dan menolak amountCents non-integer", () => {
    const p = payment("card", 1500);
    expect(Object.isFrozen(p)).toBe(true);
    expect(p).toEqual({ kind: "card", amountCents: 1500 });

    for (const bad of [10.5, NaN, "100", null]) {
      expect(() => payment("cash", bad)).toThrow(PaymentError);
    }
  });

  it("payCard menerima batas minimum 1 sen dan batas maksimum CARD_DECLINE_THRESHOLD_CENTS", () => {
    expect(payCard(1).amountCents).toBe(1);
    expect(payCard(CARD_DECLINE_THRESHOLD_CENTS).amountCents).toBe(
      CARD_DECLINE_THRESHOLD_CENTS,
    );
    expect(() => payCard(CARD_DECLINE_THRESHOLD_CENTS + 1)).toThrow(PaymentError);
    expect(() => payCard(10.5)).toThrow(PaymentError);
    expect(() => payCard(NaN)).toThrow(PaymentError);
  });

  it("payCash menolak totalCents negatif dan uang kurang", () => {
    expect(() => payCash(-1, 100)).toThrow(PaymentError);
    expect(() => payCash(500, 499)).toThrow(PaymentError);
  });

  it("changeBreakdown menolak nilai negatif dan non-integer", () => {
    for (const bad of [-1, 0.5, NaN, "100"]) {
      expect(() => changeBreakdown(bad)).toThrow(PaymentError);
    }
  });

  it("splitPay menolak pembayaran negatif atau nol", () => {
    expect(() =>
      splitPay(1000, [{ kind: "cash", amountCents: -100 }]),
    ).toThrow(PaymentError);
    expect(() =>
      splitPay(1000, [{ kind: "card", amountCents: 0 }]),
    ).toThrow(PaymentError);
  });

  it("toCents menangani spasi di tepi string dan menolak sub-cent serta NaN/undefined", () => {
    expect(toCents(" 12.34 ")).toBe(1234);
    expect(toCents("0.00")).toBe(0);
    expect(() => toCents("1.005")).toThrow(PaymentError);
    expect(() => toCents(NaN)).toThrow(PaymentError);
    expect(() => toCents(undefined)).toThrow(PaymentError);
  });
});

// ============================================================================
// 7. src/receipt.js
// ============================================================================
describe("receipt.js — Format Uang, Paginasi, ID Transaksi, dan Struk", () => {
  it("renderReceipt untuk order tax-exempt (tanpa DISCOUNT, dengan loyalty points)", () => {
    const lines = renderReceipt({
      store: "NODE-MART KIOSK",
      txn: "TXN-20260815-100000",
      when: new Date(2026, 7, 15, 10, 0, 0),
      items: [{ name: "Whole Milk 1gal", qty: 2, lineTotalCents: 850 }],
      subtotalCents: 850,
      discountCents: 0,
      taxCents: 0,
      totalCents: 850,
      tenderedCents: 1000,
      changeCents: 150,
      earnedPoints: 85,
    });

    expect(lines.some((l) => l.startsWith("DISCOUNT"))).toBe(false);
    expect(lines).toContain("+85 loyalty points");
    expect(lines).toHaveLength(13);
  });

  it("renderReceipt tetap berjalan jika daftar items kosong", () => {
    const lines = renderReceipt({
      store: "NODE-MART KIOSK",
      txn: "TXN-20260815-100000",
      when: new Date(2026, 7, 15, 10, 0, 0),
      items: [],
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
      tenderedCents: 0,
      changeCents: 0,
    });
    expect(lines[0]).toContain("NODE-MART KIOSK");
    expect(lines[lines.length - 1]).toContain("Thank you!");
  });

  it("formatMoney menolak Infinity dan -Infinity dengan TypeError", () => {
    expect(() => formatMoney(Infinity)).toThrow(TypeError);
    expect(() => formatMoney(-Infinity)).toThrow(TypeError);
  });

  it("paginate menolak perPage tidak valid dan menangani 1 elemen dengan perPage=1", () => {
    expect(paginate(["baris-1"], 1)).toEqual([["baris-1"]]);
    for (const bad of [0, -2, 1.5, "3", NaN]) {
      expect(() => paginate(["a", "b"], bad)).toThrow(RangeError);
    }
  });

  it("transactionId memformat akhir tahun dengan benar", () => {
    expect(transactionId(new Date(2026, 11, 31, 23, 59, 59))).toBe(
      "TXN-20261231-235959",
    );
  });
});

// ============================================================================
// 8. src/terminal.js
// ============================================================================
describe("terminal.js — Mock Terminal, Retry, Backoff, dan Fake Timers", () => {
  it("runCardCheckout meneruskan custom idempotencyKey dan menolak nominal di atas limit sebelum charge", async () => {
    const terminal = {
      charge: vi.fn(async () => ({ status: "approved", authCode: "A100" })),
    };

    const ok = await runCardCheckout({
      totalCents: 2500,
      terminal,
      idempotencyKey: "CUSTOM-KEY-01",
      sleep: noSleep,
    });
    expect(ok).toEqual({ ok: true, authCode: "A100", attempts: 1 });
    expect(terminal.charge).toHaveBeenCalledWith(2500, {
      idempotencyKey: "CUSTOM-KEY-01",
    });

    await expect(
      runCardCheckout({
        totalCents: CARD_DECLINE_THRESHOLD_CENTS + 1,
        terminal,
        sleep: noSleep,
      }),
    ).rejects.toThrow(PaymentError);
    expect(terminal.charge).toHaveBeenCalledTimes(1);
  });

  it("runCardRefund memvalidasi authCode dan amountCents sebelum memanggil terminal", async () => {
    const terminal = { refund: vi.fn() };

    for (const badAuth of ["", null, 123, undefined]) {
      await expect(
        runCardRefund({
          authCode: badAuth,
          amountCents: 500,
          terminal,
          sleep: noSleep,
        }),
      ).rejects.toThrow(PaymentError);
    }

    for (const badAmt of [0, -50, 1.5, NaN, "500"]) {
      await expect(
        runCardRefund({
          authCode: "AUTH1",
          amountCents: badAmt,
          terminal,
          sleep: noSleep,
        }),
      ).rejects.toThrow(PaymentError);
    }

    expect(terminal.refund).not.toHaveBeenCalled();
  });

  it("runCardRefund: declined tidak retry, exhausted mengembalikan unreachable + error terakhir", async () => {
    const declinedTerminal = {
      refund: vi.fn(async () => ({ status: "declined", reason: "EXPIRED_REFUND" })),
    };
    const resDeclined = await runCardRefund({
      authCode: "AUTH1",
      amountCents: 500,
      terminal: declinedTerminal,
      sleep: noSleep,
    });
    expect(resDeclined).toEqual({
      ok: false,
      reason: "declined",
      declineCode: "EXPIRED_REFUND",
      attempts: 1,
    });
    expect(declinedTerminal.refund).toHaveBeenCalledTimes(1);

    const brokenTerminal = {
      refund: vi
        .fn()
        .mockRejectedValueOnce(new Error("ERR_1"))
        .mockRejectedValueOnce(new Error("ERR_2"))
        .mockRejectedValueOnce(new Error("ERR_FINAL")),
    };
    const resExhausted = await runCardRefund({
      authCode: "AUTH1",
      amountCents: 500,
      terminal: brokenTerminal,
      retries: 3,
      sleep: noSleep,
    });
    expect(resExhausted).toEqual({
      ok: false,
      reason: "unreachable",
      attempts: 3,
      error: "ERR_FINAL",
    });
  });

  it.each([
    [1, 100, []],
    [2, 100, [100]],
    [3, 100, [100, 200]],
    [4, 50, [50, 100, 200]],
  ])(
    "jadwal backoff eksponensial: retries=%i backoffMs=%i -> %j",
    async (retries, backoffMs, expectedSleeps) => {
      const terminal = {
        charge: vi.fn(async () => {
          throw new Error("TIMEOUT");
        }),
      };
      const sleep = vi.fn(noSleep);
      await runCardCheckout({
        totalCents: 500,
        terminal,
        retries,
        backoffMs,
        sleep,
      });
      expect(sleep.mock.calls.map(([ms]) => ms)).toEqual(expectedSleeps);
    },
  );

  it("menangani contract violation: respons undefined / {} menjadi malformed, non-Error throw menjadi unreachable", async () => {
    const undefTerminal = { charge: vi.fn(async () => undefined) };
    expect(
      await runCardCheckout({ totalCents: 500, terminal: undefTerminal, sleep: noSleep }),
    ).toEqual({ ok: false, reason: "malformed", attempts: 1 });

    const emptyObjTerminal = { charge: vi.fn(async () => ({})) };
    expect(
      await runCardCheckout({ totalCents: 500, terminal: emptyObjTerminal, sleep: noSleep }),
    ).toEqual({ ok: false, reason: "malformed", attempts: 1 });

    const stringThrowTerminal = {
      charge: vi.fn(async () => {
        throw "RAW_STRING_ERROR";
      }),
    };
    const out = await runCardCheckout({
      totalCents: 500,
      terminal: stringThrowTerminal,
      retries: 1,
      sleep: noSleep,
    });
    expect(out.ok).toBe(false);
    expect(out.reason).toBe("unreachable");
    expect(out.attempts).toBe(1);
  });

  it("FlakyCardTerminal: menguji jalur TIMEOUT, NETWORK_DOWN, DECLINED, dan APPROVED via spy Math.random", async () => {
    const terminal = new FlakyCardTerminal();
    const rand = vi.spyOn(Math, "random");

    rand.mockReturnValue(0.01); // < 0.05 -> TIMEOUT
    const tOut = await runCardCheckout({
      totalCents: 500,
      terminal,
      retries: 1,
      sleep: noSleep,
    });
    expect(tOut).toMatchObject({ ok: false, reason: "unreachable", error: "TIMEOUT" });

    rand.mockReturnValue(0.07); // < 0.10 -> NETWORK_DOWN
    const netOut = await runCardCheckout({
      totalCents: 500,
      terminal,
      retries: 1,
      sleep: noSleep,
    });
    expect(netOut).toMatchObject({
      ok: false,
      reason: "unreachable",
      error: "NETWORK_DOWN",
    });

    rand.mockReturnValue(0.15); // < 0.25 -> DECLINED
    const decOut = await runCardCheckout({
      totalCents: 500,
      terminal,
      retries: 1,
      sleep: noSleep,
    });
    expect(decOut).toEqual({
      ok: false,
      reason: "declined",
      declineCode: "INSUFFICIENT_FUNDS",
      attempts: 1,
    });

    rand.mockReturnValue(0.5); // >= 0.25 -> APPROVED
    const appOut = await runCardCheckout({
      totalCents: 500,
      terminal,
      retries: 1,
      sleep: noSleep,
    });
    expect(appOut.ok).toBe(true);
    expect(appOut.authCode).toMatch(/^AUTH/);
  });

  it("defaultSleep bekerja deterministik dengan vi.useFakeTimers()", async () => {
    vi.useFakeTimers();
    const terminal = {
      charge: vi
        .fn()
        .mockRejectedValueOnce(new Error("TIMEOUT"))
        .mockResolvedValue({ status: "approved", authCode: "FAKE-TIMER-OK" }),
    };

    const promise = runCardCheckout({
      totalCents: 500,
      terminal,
      retries: 2,
      backoffMs: 200,
    });

    await vi.advanceTimersByTimeAsync(200);
    const out = await promise;
    expect(out).toEqual({ ok: true, authCode: "FAKE-TIMER-OK", attempts: 2 });
  });
});
