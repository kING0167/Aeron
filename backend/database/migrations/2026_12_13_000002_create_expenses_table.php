<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('expenses', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('location_id')->constrained('locations')->restrictOnDelete();
            $table->string('category', 40)->index(); // delivery, supplier_shipping, packaging, rent, utilities, marketing, salary, other
            $table->string('description', 255);
            $table->decimal('amount', 12, 2);
            $table->string('payment_method', 30)->default('cash'); // cash, gcash, maya, bank_transfer
            $table->date('expense_date')->index();
            $table->string('reference_number', 100)->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('expenses');
    }
};
