# @ois/sign-cli

Sign and verify Markdown / HTML / text files from the terminal.

## Install

From the monorepo root:

```bash
npm install
npm link --workspace=@ois/sign-cli
```

Or, after publishing:

```bash
npm install -g @ois/sign-cli
```

## Use

```bash
# Generate a key pair (saved as PEM in one file)
ois-sign keygen ./mykey.pem

# Show the symbol-id derived from a key
ois-sign whoami ./mykey.pem

# Sign a markdown post in place
ois-sign sign post.md --key ./mykey.pem --inline-key

# Sign an HTML article (inserts a hidden <oisig> block at the end)
ois-sign sign article.html --key ./mykey.pem --discovery https://ois-discovery.kathirpsmy.workers.dev

# Verify
ois-sign verify post.md
```

A signed Markdown file ends with a `---ois-signature-v1` fence; HTML files
get an `<oisig hidden></oisig>` element. Both forms verify identically.
