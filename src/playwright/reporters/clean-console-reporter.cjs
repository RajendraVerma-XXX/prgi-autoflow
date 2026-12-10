class CleanConsoleReporter {
  onBegin(config, suite) {
    this.total = suite.allTests().length;
    this.passed = 0;
    this.failed = 0;
    this.skipped = 0;
    this.startTime = Date.now();
    console.log(`\n🚀 Running ${this.total} test(s)...\n`);
  }

  onTestEnd(test, result) {
    const duration = (result.duration / 1000).toFixed(1) + 's';
    const project = test.parent?.project()?.name || '';
    const prefix = project ? `[${project}] ` : '';

    if (result.status === 'passed') {
      this.passed++;
      console.log(`  ✅ PASS  ${prefix}${test.title} (${duration})`);
    } else if (result.status === 'skipped') {
      this.skipped++;
      console.log(`  ⏭️  SKIP  ${prefix}${test.title}`);
    } else {
      this.failed++;
      console.log(`  ❌ FAIL  ${prefix}${test.title} (${duration})`);
      // Sirf main error message dikhayega (bina stack trace aur attachments ke)
      const firstError = result.errors?.[0]?.message?.split('\n')[0] || 'Unknown error';
      console.log(`     ↳ Error: ${firstError}`);
    }
  }

  onEnd(result) {
    const totalTime = ((Date.now() - this.startTime) / 1000).toFixed(1) + 's';
    console.log('\n────────────────────────────────────────');
    console.log(`📊 Summary: ${this.passed} Passed | ${this.failed} Failed | ${this.skipped} Skipped (${totalTime})`);
    console.log('────────────────────────────────────────\n');
  }

  // Yeh Playwright ke default attachment printer ko rok dega
  printsToStdio() {
    return true;
  }
}

module.exports = CleanConsoleReporter;