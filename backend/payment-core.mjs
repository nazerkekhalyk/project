export function digitsOnly(value, limit = Infinity) {
  return String(value ?? '').replace(/\D/g, '').slice(0, limit);
}

export function formatCardNumber(value) {
  return digitsOnly(value, 16).replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function formatExpiry(value) {
  const digits = digitsOnly(value, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

export function formatCardholderName(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLocaleUpperCase('kk-KZ')
    .replace(/[^\p{L}\s'-]/gu, '')
    .replace(/\s+/g, ' ')
    .slice(0, 60);
}

function passesLuhn(digits) {
  let sum = 0;
  let doubleDigit = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i]);
    if (doubleDigit) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    doubleDigit = !doubleDigit;
  }
  return sum % 10 === 0;
}

export function validateDemoCard({ number, expiry, cvv, name } = {}, now = new Date()) {
  const cardNumber = digitsOnly(number);
  const cardExpiry = String(expiry ?? '').trim();
  const securityCode = digitsOnly(cvv);
  const rawCardholderName = String(name ?? '').normalize('NFKC');
  const cardholderName = formatCardholderName(rawCardholderName).trim();
  const errors = {};

  if (!/^\d{16}$/.test(cardNumber) || !passesLuhn(cardNumber)) {
    errors.number = '16 цифрдан тұратын жарамды сынақ карта нөмірін енгізіңіз.';
  }

  const expiryMatch = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(cardExpiry);
  if (!expiryMatch) {
    errors.expiry = 'Мерзімді АА/ЖЖ үлгісінде енгізіңіз.';
  } else {
    const month = Number(expiryMatch[1]);
    const year = 2000 + Number(expiryMatch[2]);
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    const expired = year < currentYear || (year === currentYear && month < currentMonth);
    const beyondTenYears = year > currentYear + 10 || (year === currentYear + 10 && month > currentMonth);
    if (expired) errors.expiry = 'Картаның мерзімі өтіп кеткен.';
    else if (beyondTenYears) errors.expiry = 'Картаның мерзімі 10 жылдан аспауы керек.';
  }

  if (!/^\d{3}$/.test(securityCode)) errors.cvv = 'CVV өрісіне тек 3 цифр енгізіңіз.';
  const invalidNameCharacter = Array.from(rawCardholderName).some(char => !(/[\p{L}\s'-]/u.test(char)));
  if (invalidNameCharacter || cardholderName.length < 2 || !/^\p{L}+(?:[ '-]\p{L}+)*$/u.test(cardholderName)) {
    errors.name = 'Картадағыдай иесінің атын тек әріптермен енгізіңіз.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalized: { number: cardNumber, expiry: cardExpiry, cvv: securityCode, name: cardholderName }
  };
}
