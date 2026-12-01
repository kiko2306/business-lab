# Control-plane backups carry the sealing key

A control-plane backup is useless on a fresh host if the key that seals stored secrets (`JWT_SECRET`) is not in it, because every sealed value would be unreadable after restore. We include the sealing key inside the encrypted backup archive so a backup restores on new hardware. The trade-off: whoever holds the backup encryption passphrase can unseal everything, so the passphrase is now the single secret that protects the whole control plane.
