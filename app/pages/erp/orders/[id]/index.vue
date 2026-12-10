<script setup lang="ts">
definePageMeta({
  redirect: to => ({
    path: `/erp/sales/${encodeURIComponent(String(to.params.id))}`,
    query: to.query,
    hash: to.hash,
  }),
})
</script>
