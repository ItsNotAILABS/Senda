//! The same bill the desk and a third-party agent write. The link is SHA-512.

use sha2::{Digest, Sha512};

pub fn bill_body(kind: &str, agent: &str, pay_to: &str, amount: &str, resource: &str, transaction: &str) -> Result<String, &'static str> {
    if kind != "platform" && kind != "third-party" {
        return Err("kind");
    }
    Ok(format!("SENDA-BILL-1\n{kind}\n{agent}\n{pay_to}\n{amount}\n{resource}\n{transaction}"))
}

pub fn entry_hash(n: u64, prev: &str, body: &str) -> Result<String, &'static str> {
    if n < 1 || prev.len() != 128 {
        return Err("link");
    }
    let text = format!("{n}\n{prev}\n{body}");
    Ok(hex(&Sha512::digest(text.as_bytes())))
}

pub fn checkpoint_due(n: u64) -> bool {
    n > 0 && n % 100 == 0
}

fn hex(bytes: &[u8]) -> String {
    const DIGITS: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        out.push(DIGITS[(byte >> 4) as usize] as char);
        out.push(DIGITS[(byte & 0x0f) as usize] as char);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_chain_links() {
        let body = bill_body("platform", "Desk", "pay", "100000", "/agents", "").unwrap();
        let first = entry_hash(1, &"0".repeat(128), &body).unwrap();
        assert_eq!(
            first,
            "8b21ac7c5e83da745ed3121518900c5dc6cb5edb657fa69561ecb6767e2d72abe078478dab98ff38e701a34b208aa8078c4e432c1572bf5bed07b675fd3cc5a9"
        );
        assert_eq!(first.len(), 128);
        let next = entry_hash(2, &first, &body).unwrap();
        assert_ne!(first, next);
        assert!(entry_hash(1, "00", &body).is_err());
        assert!(!checkpoint_due(99));
        assert!(checkpoint_due(100));
    }
}
