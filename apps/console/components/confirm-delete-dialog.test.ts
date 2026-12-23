import test, { describe } from "node:test"
import assert from "node:assert/strict"
import React from "react"
import ReactDOMServer from "react-dom/server"
import {
  ConfirmDeleteDialog,
  matchesDeleteVerification,
} from "./confirm-delete-dialog"

describe("components/ConfirmDeleteDialog", () => {
  test("matchesDeleteVerification enforces exact trimmed match", () => {
    assert.equal(matchesDeleteVerification("test@a.com", "test@a.com"), true)
    assert.equal(matchesDeleteVerification("  test@a.com  ", "test@a.com"), true)
    assert.equal(matchesDeleteVerification("TEST@a.com", "test@a.com"), false)
    assert.equal(matchesDeleteVerification("test@a", "test@a.com"), false)
    assert.equal(matchesDeleteVerification("", "DELETE"), false)
    assert.equal(matchesDeleteVerification("DELETE", ""), false)
  })

  test("renders closed ConfirmDeleteDialog safely on SSR", () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(ConfirmDeleteDialog, {
        open: false,
        onOpenChange: () => {},
        title: "Delete User Account",
        description: "This permanently removes the user account.",
        confirmText: "test@a.com",
        confirmButtonLabel: "Delete Account",
        onConfirm: async () => ({ success: true }),
      })
    )
    assert.equal(html, "")
  })
})
