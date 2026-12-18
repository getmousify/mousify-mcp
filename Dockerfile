# For directory sandboxes (Glama and similar), which build and run MCP servers on Linux.
# Mousify itself is a Windows app, so here the launcher answers as its stand-in:
# it lists the Mousify tools (tools.json) and tells the assistant how to install Mousify.
FROM node:22-alpine
WORKDIR /app
COPY package.json tools.json ./
COPY bin ./bin
ENTRYPOINT ["node", "bin/mousify-mcp.js"]
